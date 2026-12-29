/** Fail-closed gate: nothing under /api/admin runs without passing through here. */
import { readSessionCookie, verifySessionToken } from '../../../server/auth';
import { LOGIN_PATH, SAFE_METHODS, STATUS } from '../../../server/constants';
import { error, isSameOrigin, withBaseHeaders } from '../../../server/http';
import type { Env } from '../../../server/types';

export const onRequest: PagesFunction<Env> = async ({ request, env, next }) => {
  // Without both secrets and the storage binding the admin area does not exist.
  if (!env.ADMIN_PASSWORD || !env.SESSION_SECRET || !env.PORTFOLIO_KV) {
    return error('Not found', STATUS.notFound);
  }

  const isLogin = request.method === 'POST' && new URL(request.url).pathname === LOGIN_PATH;
  if (!isLogin) {
    const token = readSessionCookie(request);
    if (!token || !(await verifySessionToken(token, env.SESSION_SECRET))) {
      return error('Unauthorized', STATUS.unauthorized);
    }
  }

  if (!SAFE_METHODS.includes(request.method) && !isSameOrigin(request)) {
    return error('Forbidden', STATUS.forbidden);
  }

  return withBaseHeaders(await next());
};
