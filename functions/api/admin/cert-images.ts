/** Certificate images for the admin page: list, add one, and save captions, order and removals. */
import {
  certImageKey,
  commitCertImages,
  hasUnknownImage,
  isCertImageSide,
  loadCertImages,
  lookupCertImages,
  newCertImageId,
  validateCaption,
  validateCertImageList,
  type CertImageMetadata,
} from '../../../server/certImages';
import { CERT_UPLOAD_OVERHEAD_BYTES, JSON_MAX_BYTES, PHOTO_MAX_BYTES, STATUS } from '../../../server/constants';
import { error, json, readJson, readLimited } from '../../../server/http';
import type { Env } from '../../../server/types';
import { checkUpload } from '../../../server/upload';

const TOO_LARGE = 'Image must be 2 MB or smaller.';
const UNREADABLE = 'The upload could not be read.';
const CHANGED = 'The images changed since this page was opened. Wait a minute, then reload this page.';

function parseJson(value: unknown): unknown {
  try {
    return typeof value === 'string' ? (JSON.parse(value) as unknown) : undefined;
  } catch {
    return undefined;
  }
}

/** Reads the multipart body without ever holding more than the limit. */
async function readForm(request: Request): Promise<FormData | Response> {
  const body = await readLimited(request, PHOTO_MAX_BYTES + CERT_UPLOAD_OVERHEAD_BYTES);
  if (!body) {
    return error(TOO_LARGE, STATUS.tooLarge);
  }
  const headers = { 'Content-Type': request.headers.get('Content-Type') ?? '' };
  const form = await new Response(body, { headers }).formData().catch(() => null);
  return form ?? error(UNREADABLE, STATUS.badRequest);
}

/** Checks everything about an upload; nothing is written here. */
async function readUpload(form: FormData) {
  const image: unknown = form.get('image');
  if (!(image instanceof File)) {
    return error(UNREADABLE, STATUS.badRequest);
  }
  const bytes = new Uint8Array(await image.arrayBuffer());
  const check = checkUpload(bytes, image.type);
  if (!check.ok) {
    return error(check.status === STATUS.tooLarge ? TOO_LARGE : check.message, check.status);
  }
  const caption = validateCaption(form.get('caption'));
  if (!caption.ok) {
    return error(caption.message, STATUS.badRequest, 'caption');
  }
  const width = Number(form.get('width'));
  const height = Number(form.get('height'));
  if (!isCertImageSide(width) || !isCertImageSide(height)) {
    return error('The picture size is not accepted.', STATUS.badRequest);
  }
  const input = { items: parseJson(form.get('items')), removed: parseJson(form.get('removed')) };
  const list = validateCertImageList(input, 1);
  if (!list.ok) {
    return error(list.message, STATUS.badRequest, list.field);
  }
  const metadata: CertImageMetadata = { contentType: check.type, width, height };
  return { bytes, metadata, caption: caption.value, list };
}

export const onRequestGet: PagesFunction<Env> = async ({ env }) =>
  json({ items: await loadCertImages(env.PORTFOLIO_KV) });

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const form = await readForm(request);
  if (form instanceof Response) {
    return form;
  }
  const upload = await readUpload(form);
  if (upload instanceof Response) {
    return upload;
  }
  const kv = env.PORTFOLIO_KV;
  const existing = await lookupCertImages(kv, upload.list.items);
  if (!existing.ok) {
    return error(existing.message, STATUS.badRequest, existing.field);
  }
  if (hasUnknownImage(await loadCertImages(kv), upload.list.items, upload.list.removed)) {
    return error(CHANGED, STATUS.conflict);
  }
  const id = newCertImageId();
  const { width, height } = upload.metadata;
  const items = [...existing.items, { id, caption: upload.caption, width, height }];
  // Bytes first: if saving the list then fails, nothing points at a missing image.
  await kv.put(certImageKey(id), upload.bytes, { metadata: upload.metadata });
  await commitCertImages(kv, items, upload.list.removed);
  // The page must use this list: reading storage again could return an older one.
  return json({ items }, STATUS.created);
};

export const onRequestPut: PagesFunction<Env> = async ({ request, env }) => {
  const list = validateCertImageList(await readJson(request, JSON_MAX_BYTES));
  if (!list.ok) {
    return error(list.message, STATUS.badRequest, list.field);
  }
  const kv = env.PORTFOLIO_KV;
  const found = await lookupCertImages(kv, list.items);
  if (!found.ok) {
    return error(found.message, STATUS.badRequest, found.field);
  }
  if (hasUnknownImage(await loadCertImages(kv), list.items, list.removed)) {
    return error(CHANGED, STATUS.conflict);
  }
  await commitCertImages(kv, found.items, list.removed);
  return json({ items: found.items });
};
