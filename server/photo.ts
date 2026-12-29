/** Photo storage: bytes under one KV key, content type and version in its metadata. */
import { KV_KEYS, type ImageType } from './constants';

export interface PhotoMetadata {
  contentType: ImageType;
  version: string;
}

export interface PhotoState {
  hasPhoto: boolean;
  photoVersion: string;
}

/** Streams only to reach the metadata, then cancels without downloading the image. */
export async function readPhotoState(kv: KVNamespace): Promise<PhotoState> {
  const { value, metadata } = await kv.getWithMetadata<PhotoMetadata>(KV_KEYS.photo, 'stream');
  await value?.cancel();
  return { hasPhoto: value !== null, photoVersion: metadata?.version ?? '' };
}
