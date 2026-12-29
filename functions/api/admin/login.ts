import {
  clearFailures,
  createSessionToken,
  isThrottled,
  recordFailure,
  sessionCookie,
  verifyPassword,
} from '../../../server/auth';
import { JSON_MAX_BYTES, STATUS } from '../../../server/constants';
import { empty, error, readJson } from '../../../server/http';
import type { Env } from '../../../server/types';

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  // The middleware already guarantees both secrets; re-checked so this handler fails closed alone.
  if (!env.ADMIN_PASSWORD || !env.SESSION_SECRET) {
    return error('Not found', STATUS.notFound);
  }
  const ip = request.headers.get('CF-Connecting-IP') ?? 'unknown';
  if (await isThrottled(env.PORTFOLIO_KV, ip)) {
    return error('Too many attempts. Try again later.', STATUS.tooMany);
  }

  const body = await readJson(request, JSON_MAX_BYTES);
  const password = typeof body === 'object' && body !== null ? (body as { password?: unknown }).password : undefined;
  if (typeof password !== 'string' || password === '') {
    return error('Bad request', STATUS.badRequest);
  }

  if (!(await verifyPassword(password, env.ADMIN_PASSWORD))) {
    await recordFailure(env.PORTFOLIO_KV, ip);
    return error('Invalid credentials', STATUS.unauthorized);
  }

  await clearFailures(env.PORTFOLIO_KV, ip);
  return empty({ 'Set-Cookie': sessionCookie(await createSessionToken(env.SESSION_SECRET)) });
};
