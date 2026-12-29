import { describe, expect, it } from 'vitest';
import {
  clearFailures,
  constantTimeEqual,
  createSessionToken,
  isThrottled,
  readSessionCookie,
  recordFailure,
  sessionCookie,
  verifyPassword,
  verifySessionToken,
  type ThrottleStore,
} from '../server/auth';

const SECRET = 'test-secret-not-used-anywhere-else';
const NOW = 1_800_000_000_000;
const TWO_HOURS_MS = 2 * 60 * 60 * 1000;

describe('session tokens', () => {
  it('verifies what it signed', async () => {
    const token = await createSessionToken(SECRET, NOW);
    expect(await verifySessionToken(token, SECRET, NOW + 1000)).toBe(true);
  });

  it('rejects a tampered signature or expiry', async () => {
    const [expires, nonce, signature] = (await createSessionToken(SECRET, NOW)).split('.') as [string, string, string];
    const flipped = (signature.startsWith('A') ? 'B' : 'A') + signature.slice(1);
    expect(await verifySessionToken(`${expires}.${nonce}.${flipped}`, SECRET, NOW)).toBe(false);
    expect(await verifySessionToken(`${Number(expires) + 60}.${nonce}.${signature}`, SECRET, NOW)).toBe(false);
  });

  it('rejects an expired token', async () => {
    const token = await createSessionToken(SECRET, NOW);
    expect(await verifySessionToken(token, SECRET, NOW + TWO_HOURS_MS)).toBe(false);
  });

  it('rejects the wrong secret and malformed values', async () => {
    const token = await createSessionToken(SECRET, NOW);
    expect(await verifySessionToken(token, 'another-secret', NOW)).toBe(false);
    for (const bad of ['', 'a.b', `${token}.extra`]) {
      expect(await verifySessionToken(bad, SECRET, NOW)).toBe(false);
    }
  });

  it('round-trips through a hardened __Host- cookie', async () => {
    const token = await createSessionToken(SECRET, NOW);
    const header = sessionCookie(token);
    expect(header).toMatch(/^__Host-session=.+; HttpOnly; Secure; SameSite=Strict; Path=\/; Max-Age=7200$/);
    expect(header).not.toContain('Domain');
    const request = new Request('https://example.test/', { headers: { Cookie: `a=1; __Host-session=${token}` } });
    expect(readSessionCookie(request)).toBe(token);
  });
});

describe('comparison', () => {
  it('handles equal, unequal and different-length input', () => {
    expect(constantTimeEqual(Uint8Array.of(1, 2, 3), Uint8Array.of(1, 2, 3))).toBe(true);
    expect(constantTimeEqual(Uint8Array.of(1, 2, 3), Uint8Array.of(1, 2, 4))).toBe(false);
    expect(constantTimeEqual(Uint8Array.of(1, 2), Uint8Array.of(1, 2, 0))).toBe(false);
  });

  it('checks passwords', async () => {
    expect(await verifyPassword('right', 'right')).toBe(true);
    expect(await verifyPassword('wrong', 'right')).toBe(false);
    expect(await verifyPassword('', 'right')).toBe(false);
  });
});

function memoryStore(): ThrottleStore & { advance(seconds: number): void } {
  const entries = new Map<string, { value: string; expires: number }>();
  let clock = 0;
  return {
    advance: (seconds) => {
      clock += seconds;
    },
    get: async (key) => {
      const entry = entries.get(key);
      return entry && entry.expires > clock ? entry.value : null;
    },
    put: async (key, value, { expirationTtl }) => {
      entries.set(key, { value, expires: clock + expirationTtl });
    },
    delete: async (key) => {
      entries.delete(key);
    },
  };
}

describe('login throttling', () => {
  it('blocks after the fifth failure, per address, until the window expires', async () => {
    const store = memoryStore();
    for (let attempt = 0; attempt < 4; attempt += 1) {
      await recordFailure(store, '203.0.113.1');
    }
    expect(await isThrottled(store, '203.0.113.1')).toBe(false);
    await recordFailure(store, '203.0.113.1');
    expect(await isThrottled(store, '203.0.113.1')).toBe(true);
    expect(await isThrottled(store, '203.0.113.2')).toBe(false);
    store.advance(901);
    expect(await isThrottled(store, '203.0.113.1')).toBe(false);
  });

  it('forgets failures when cleared', async () => {
    const store = memoryStore();
    for (let attempt = 0; attempt < 5; attempt += 1) {
      await recordFailure(store, 'ip');
    }
    await clearFailures(store, 'ip');
    expect(await isThrottled(store, 'ip')).toBe(false);
  });
});
