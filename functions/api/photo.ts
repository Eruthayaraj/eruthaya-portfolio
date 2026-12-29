import { KV_KEYS, PHOTO_CACHE_CONTROL, STATUS } from '../../server/constants';
import { error } from '../../server/http';
import type { PhotoMetadata } from '../../server/photo';
import type { Env } from '../../server/types';

export const onRequestGet: PagesFunction<Env> = async ({ env }) => {
  if (!env.PORTFOLIO_KV) {
    return error('No photo', STATUS.notFound);
  }
  const { value, metadata } = await env.PORTFOLIO_KV.getWithMetadata<PhotoMetadata>(KV_KEYS.photo, 'arrayBuffer');
  if (!value || !metadata) {
    return error('No photo', STATUS.notFound);
  }
  return new Response(value, {
    headers: {
      'Content-Type': metadata.contentType,
      'Cache-Control': PHOTO_CACHE_CONTROL,
      'Content-Security-Policy': "default-src 'none'",
      'X-Content-Type-Options': 'nosniff',
      'X-Robots-Tag': 'noindex',
    },
  });
};
