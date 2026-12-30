import { certImageKey, type CertImageMetadata } from '../../../server/certImages';
import { CERT_IMAGE_ID_PATTERN, PHOTO_CACHE_CONTROL, STATUS } from '../../../server/constants';
import { error } from '../../../server/http';
import type { Env } from '../../../server/types';

export const onRequestGet: PagesFunction<Env> = async ({ env, params }) => {
  const id = String(params.id ?? '');
  if (!env.PORTFOLIO_KV || !CERT_IMAGE_ID_PATTERN.test(id)) {
    return error('No image', STATUS.notFound);
  }
  const { value, metadata } = await env.PORTFOLIO_KV.getWithMetadata<CertImageMetadata>(certImageKey(id), 'arrayBuffer');
  if (!value || !metadata) {
    return error('No image', STATUS.notFound);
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
