import { KV_KEYS, PHOTO_MAX_BYTES, STATUS } from '../../../server/constants';
import { empty, error, json, readLimited } from '../../../server/http';
import type { PhotoMetadata } from '../../../server/photo';
import type { Env } from '../../../server/types';
import { checkUpload } from '../../../server/upload';

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const bytes = await readLimited(request, PHOTO_MAX_BYTES);
  if (!bytes) {
    return error('Photo must be 2 MB or smaller.', STATUS.tooLarge);
  }
  const check = checkUpload(bytes, request.headers.get('Content-Type'));
  if (!check.ok) {
    return error(check.message, check.status);
  }
  const metadata: PhotoMetadata = { contentType: check.type, version: String(Date.now()) };
  await env.PORTFOLIO_KV.put(KV_KEYS.photo, bytes, { metadata });
  return json({ hasPhoto: true, photoVersion: metadata.version }, STATUS.created);
};

export const onRequestDelete: PagesFunction<Env> = async ({ env }) => {
  await env.PORTFOLIO_KV.delete(KV_KEYS.photo);
  return empty();
};
