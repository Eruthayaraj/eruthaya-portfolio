/** Certificate images: an ordered list under one KV key, each picture's bytes and size under its own key. */
import { CERT_IMAGES } from '../src/constants';
import { CERT_IMAGE_ID_BYTES, CERT_IMAGE_ID_PATTERN, CERT_REMOVED_MAX, KV_KEYS, type ImageType } from './constants';
import { cleanText } from './content';

export interface CertImageEntry {
  id: string;
  caption: string;
  width: number;
  height: number;
}

export interface CertImageMetadata {
  contentType: ImageType;
  width: number;
  height: number;
}

export type CaptionedImage = Pick<CertImageEntry, 'id' | 'caption'>;

interface Rejected {
  ok: false;
  field: string;
  message: string;
}

export type CaptionCheck = { ok: true; value: string } | { ok: false; message: string };
export type CertListCheck = { ok: true; items: CaptionedImage[]; removed: string[] } | Rejected;
export type CertLookup = { ok: true; items: CertImageEntry[] } | Rejected;

const TOO_MANY = `You can have at most ${CERT_IMAGES.max} certificate images.`;
const UNREADABLE = 'The image list could not be read. Reload this page.';
const GONE = 'An image is no longer available. Reload this page.';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isId = (value: unknown): value is string => typeof value === 'string' && CERT_IMAGE_ID_PATTERN.test(value);

export const isCertImageSide = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= CERT_IMAGES.maxEdge;

const reject = (field: string, message: string): Rejected => ({ ok: false, field, message });

export const certImageKey = (id: string): string => `${KV_KEYS.certImagePrefix}${id}`;

export function newCertImageId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(CERT_IMAGE_ID_BYTES));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export const cleanCaption = (value: string): string => cleanText(value, false);

/** A caption is required because it is also the picture's alternative text. */
export function validateCaption(value: unknown): CaptionCheck {
  const cleaned = typeof value === 'string' ? cleanCaption(value) : '';
  if (cleaned === '') {
    return { ok: false, message: 'Type a caption for the image.' };
  }
  if (cleaned.length > CERT_IMAGES.captionMax) {
    return { ok: false, message: `The caption can be at most ${CERT_IMAGES.captionMax} characters.` };
  }
  return { ok: true, value: cleaned };
}

function isCertImageEntry(value: unknown): value is CertImageEntry {
  if (!isRecord(value)) {
    return false;
  }
  const caption = validateCaption(value.caption);
  return (
    isId(value.id) &&
    caption.ok &&
    caption.value === value.caption &&
    isCertImageSide(value.width) &&
    isCertImageSide(value.height)
  );
}

/** Fails open: anything unexpected in storage shows no images. */
export function parseStoredCertImages(stored: string | null): CertImageEntry[] {
  let data: unknown = null;
  try {
    data = stored ? JSON.parse(stored) : null;
  } catch {
    return [];
  }
  const valid = Array.isArray(data) && data.length <= CERT_IMAGES.max && data.every(isCertImageEntry);
  return valid ? (data as CertImageEntry[]) : [];
}

export async function loadCertImages(kv: KVNamespace): Promise<CertImageEntry[]> {
  return parseStoredCertImages(await kv.get(KV_KEYS.certImages));
}

/** Checks the shape of what the admin page sends. `reserve` counts images about to be added. */
export function validateCertImageList(input: unknown, reserve = 0): CertListCheck {
  if (!isRecord(input) || !Array.isArray(input.items) || !Array.isArray(input.removed)) {
    return reject('items', UNREADABLE);
  }
  const rawItems = input.items as unknown[];
  const removed = input.removed as unknown[];
  if (rawItems.length + reserve > CERT_IMAGES.max) {
    return reject('items', TOO_MANY);
  }
  if (removed.length > CERT_REMOVED_MAX || !removed.every(isId)) {
    return reject('removed', UNREADABLE);
  }
  const seen = new Set<string>(removed);
  const items: CaptionedImage[] = [];
  for (const [index, raw] of rawItems.entries()) {
    if (!isRecord(raw) || !isId(raw.id)) {
      return reject(`items.${index}`, UNREADABLE);
    }
    // Also catches an id that is both kept and removed.
    if (items.some((item) => item.id === raw.id) || seen.has(raw.id)) {
      return reject(`items.${index}`, UNREADABLE);
    }
    const caption = validateCaption(raw.caption);
    if (!caption.ok) {
      return reject(`items.${index}.caption`, `Image ${index + 1}: ${caption.message}`);
    }
    items.push({ id: raw.id, caption: caption.value });
  }
  return { ok: true, items, removed: [...new Set(removed)] };
}

/** Streams only to reach the metadata, then cancels without downloading the image. */
async function readImageSize(kv: KVNamespace, id: string): Promise<CertImageMetadata | null> {
  const { value, metadata } = await kv.getWithMetadata<CertImageMetadata>(certImageKey(id), 'stream');
  await value?.cancel();
  const usable = value !== null && isCertImageSide(metadata?.width) && isCertImageSide(metadata?.height);
  return usable ? metadata : null;
}

/**
 * The stored list can be a minute out of date, so it is not used to check what the page sends.
 * Each image's own key proves it exists and gives its size.
 */
export async function lookupCertImages(kv: KVNamespace, items: readonly CaptionedImage[]): Promise<CertLookup> {
  const sizes = await Promise.all(items.map((item) => readImageSize(kv, item.id)));
  const found: CertImageEntry[] = [];
  for (const [index, item] of items.entries()) {
    const size = sizes[index];
    if (!size) {
      return reject(`items.${index}`, GONE);
    }
    found.push({ ...item, width: size.width, height: size.height });
  }
  return { ok: true, items: found };
}

/** True when storage holds an image the page neither keeps nor removes, so saving would lose it. */
export function hasUnknownImage(
  stored: readonly CertImageEntry[],
  items: readonly CaptionedImage[],
  removed: readonly string[],
): boolean {
  const known = new Set([...items.map((item) => item.id), ...removed]);
  return stored.some((entry) => !known.has(entry.id));
}

/**
 * Saves the list first and deletes bytes afterwards, so the list never points at a missing image.
 * Only images the page asked to remove are deleted.
 */
export async function commitCertImages(
  kv: KVNamespace,
  next: readonly CertImageEntry[],
  removed: readonly string[],
): Promise<void> {
  await kv.put(KV_KEYS.certImages, JSON.stringify(next));
  for (const id of removed) {
    await kv.delete(certImageKey(id));
  }
}
