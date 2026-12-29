/** Upload checks: the file's own magic bytes decide its type, never the header alone. */
import { ALLOWED_IMAGE_TYPES, PHOTO_MAX_BYTES, STATUS, type ImageType } from './constants';

const JPEG = [0xff, 0xd8, 0xff];
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const RIFF = [0x52, 0x49, 0x46, 0x46];
const WEBP = [0x57, 0x45, 0x42, 0x50];
const WEBP_TAG_OFFSET = 8;

const matches = (bytes: Uint8Array, signature: number[], offset = 0): boolean =>
  signature.every((value, i) => bytes[offset + i] === value);

export function sniffImageType(bytes: Uint8Array): ImageType | null {
  if (matches(bytes, JPEG)) {
    return 'image/jpeg';
  }
  if (matches(bytes, PNG)) {
    return 'image/png';
  }
  if (matches(bytes, RIFF) && matches(bytes, WEBP, WEBP_TAG_OFFSET)) {
    return 'image/webp';
  }
  return null;
}

export type UploadCheck =
  | { ok: true; type: ImageType }
  | { ok: false; status: number; message: string };

export function checkUpload(bytes: Uint8Array, declaredType: string | null): UploadCheck {
  if (bytes.byteLength > PHOTO_MAX_BYTES) {
    return { ok: false, status: STATUS.tooLarge, message: 'Photo must be 2 MB or smaller.' };
  }
  const sniffed = sniffImageType(bytes);
  const declared = declaredType?.split(';')[0]?.trim().toLowerCase();
  if (!sniffed || declared !== sniffed || !ALLOWED_IMAGE_TYPES.includes(sniffed)) {
    return { ok: false, status: STATUS.unsupportedType, message: 'Upload a JPEG, PNG or WebP image.' };
  }
  return { ok: true, type: sniffed };
}
