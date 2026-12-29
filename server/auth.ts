/** Password check, signed session cookie and login throttling (Web Crypto only). */
import {
  KV_KEYS,
  LOGIN_MAX_FAILURES,
  LOGIN_WINDOW_SECONDS,
  SESSION_COOKIE,
  SESSION_NONCE_BYTES,
  SESSION_TTL_SECONDS,
} from './constants';

const encoder = new TextEncoder();
const COOKIE_ATTRIBUTES = 'HttpOnly; Secure; SameSite=Strict; Path=/';

/** The subset of KVNamespace used for throttling, so it can be faked in tests. */
export interface ThrottleStore {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options: { expirationTtl: number }): Promise<void>;
  delete(key: string): Promise<void>;
}

export function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  const length = Math.max(a.length, b.length);
  let difference = a.length ^ b.length;
  for (let i = 0; i < length; i += 1) {
    difference |= (a[i] ?? 0) ^ (b[i] ?? 0);
  }
  return difference === 0;
}

async function sha256(value: string): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(value)));
}

/** Digest first, so comparison time does not depend on either password's length. */
export async function verifyPassword(supplied: string, expected: string): Promise<boolean> {
  return constantTimeEqual(await sha256(supplied), await sha256(expected));
}

function base64Url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

async function sign(payload: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign',
  ]);
  return base64Url(new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(payload))));
}

/** Token format: `exp.nonce.signature`, expiry in epoch seconds. */
export async function createSessionToken(secret: string, nowMs: number = Date.now()): Promise<string> {
  const expires = Math.floor(nowMs / 1000) + SESSION_TTL_SECONDS;
  const nonce = base64Url(crypto.getRandomValues(new Uint8Array(SESSION_NONCE_BYTES)));
  const payload = `${expires}.${nonce}`;
  return `${payload}.${await sign(payload, secret)}`;
}

export async function verifySessionToken(token: string, secret: string, nowMs: number = Date.now()): Promise<boolean> {
  const [expires, nonce, signature, extra] = token.split('.');
  if (!expires || !nonce || !signature || extra !== undefined) {
    return false;
  }
  const expected = await sign(`${expires}.${nonce}`, secret);
  if (!constantTimeEqual(encoder.encode(signature), encoder.encode(expected))) {
    return false;
  }
  return Number(expires) > Math.floor(nowMs / 1000);
}

export function readSessionCookie(request: Request): string | null {
  const header = request.headers.get('Cookie') ?? '';
  for (const part of header.split(';')) {
    const [name, ...value] = part.trim().split('=');
    if (name === SESSION_COOKIE) {
      return value.join('=');
    }
  }
  return null;
}

export function sessionCookie(token: string): string {
  return `${SESSION_COOKIE}=${token}; ${COOKIE_ATTRIBUTES}; Max-Age=${SESSION_TTL_SECONDS}`;
}

export function clearedSessionCookie(): string {
  return `${SESSION_COOKIE}=; ${COOKIE_ATTRIBUTES}; Max-Age=0`;
}

const failureKey = (ip: string): string => `${KV_KEYS.loginFailPrefix}${ip}`;

async function failureCount(store: ThrottleStore, ip: string): Promise<number> {
  return Number((await store.get(failureKey(ip))) ?? '0') || 0;
}

// KV is eventually consistent, so these counters are best effort: a burst spread across
// locations can exceed the limit slightly. That is acceptable for a personal site.
export async function isThrottled(store: ThrottleStore, ip: string): Promise<boolean> {
  return (await failureCount(store, ip)) >= LOGIN_MAX_FAILURES;
}

export async function recordFailure(store: ThrottleStore, ip: string): Promise<void> {
  const next = (await failureCount(store, ip)) + 1;
  await store.put(failureKey(ip), String(next), { expirationTtl: LOGIN_WINDOW_SECONDS });
}

export async function clearFailures(store: ThrottleStore, ip: string): Promise<void> {
  await store.delete(failureKey(ip));
}
