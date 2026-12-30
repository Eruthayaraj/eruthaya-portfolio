import { afterEach, describe, expect, it, vi } from 'vitest';
import { fitBox } from '../admin/crop';
import { onRequestPost, onRequestPut } from '../functions/api/admin/cert-images';
import { onRequestGet as getImage } from '../functions/api/cert-image/[id]';
import { onRequest } from '../functions/index';
import {
  certImageKey,
  newCertImageId,
  parseStoredCertImages,
  validateCaption,
  validateCertImageList,
  type CertImageEntry,
} from '../server/certImages';
import { CERT_IMAGE_ID_PATTERN, DEFAULT_SETTINGS, KV_KEYS, PHOTO_MAX_BYTES } from '../server/constants';
import { emptyContent } from '../server/content';
import { buildEdits, certImageEdits } from '../server/render';

const ID_A = 'aaaaaaaaaaaaaaaa';
const ID_B = 'bbbbbbbbbbbbbbbb';
const ID_C = 'cccccccccccccccc';
const PNG = Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00);
const entry = (id: string, caption = 'Certificate'): CertImageEntry => ({ id, caption, width: 800, height: 600 });

/** Small in-memory KV. With `staleList` the image list reads as it was at creation time. */
function fakeKv(initial: CertImageEntry[] = [], options: { staleList?: boolean } = {}) {
  const data = new Map<string, { value: unknown; metadata: unknown }>();
  const listText = initial.length ? JSON.stringify(initial) : null;
  if (listText) {
    data.set(KV_KEYS.certImages, { value: listText, metadata: null });
  }
  for (const { id, width, height } of initial) {
    data.set(certImageKey(id), { value: PNG, metadata: { contentType: 'image/png', width, height } });
  }
  const kv = {
    get: (key: string) =>
      Promise.resolve(options.staleList && key === KV_KEYS.certImages ? listText : (data.get(key)?.value ?? null)),
    getWithMetadata: (key: string, type: string) => {
      const found = data.get(key);
      const value = !found ? null : type === 'stream' ? new Blob([PNG]).stream() : found.value;
      return Promise.resolve({ value, metadata: found?.metadata ?? null });
    },
    put: (key: string, value: unknown, extra?: { metadata?: unknown }) => {
      data.set(key, { value, metadata: extra?.metadata ?? null });
      return Promise.resolve();
    },
    delete: (key: string) => {
      data.delete(key);
      return Promise.resolve();
    },
  };
  const list = (): CertImageEntry[] => parseStoredCertImages((data.get(KV_KEYS.certImages)?.value as string) ?? null);
  return { kv, data, list };
}

type Handler = typeof onRequestPost;
const call = async (handler: Handler, request: Request, kv: unknown): Promise<Response> =>
  (await handler({ request, env: { PORTFOLIO_KV: kv } } as unknown as Parameters<Handler>[0])) as unknown as Response;

interface Body {
  items: CertImageEntry[];
  error?: string;
}

async function post(kv: unknown, items: CertImageEntry[], caption: string, removed: string[] = []) {
  const form = new FormData();
  form.set('image', new Blob([PNG], { type: 'image/png' }), 'certificate.png');
  form.set('caption', caption);
  form.set('width', '1600');
  form.set('height', '1200');
  form.set('items', JSON.stringify(items.map(({ id, caption: text }) => ({ id, caption: text }))));
  form.set('removed', JSON.stringify(removed));
  const request = new Request('https://x.test/api/admin/cert-images', { method: 'POST', body: form });
  const response = await call(onRequestPost, request, kv);
  return { status: response.status, body: (await response.json()) as Body };
}

async function put(kv: unknown, items: { id: string; caption: string }[], removed: string[] = []) {
  const request = new Request('https://x.test/api/admin/cert-images', {
    method: 'PUT',
    body: JSON.stringify({ items, removed }),
  });
  const response = await call(onRequestPut, request, kv);
  return { status: response.status, body: (await response.json()) as Body };
}

describe('captions and ids', () => {
  it('requires a caption of at most 120 characters', () => {
    expect(validateCaption('').ok).toBe(false);
    expect(validateCaption('   \n ').ok).toBe(false);
    expect(validateCaption(12).ok).toBe(false);
    expect(validateCaption('a'.repeat(120)).ok).toBe(true);
    expect(validateCaption('a'.repeat(121)).ok).toBe(false);
  });

  it('strips control characters and keeps one line', () => {
    expect(validateCaption(' NISM\r\nV-A\u0007 ')).toEqual({ ok: true, value: 'NISM V-A' });
  });

  it('makes ids that match the pattern', () => {
    for (let i = 0; i < 20; i += 1) {
      expect(newCertImageId()).toMatch(CERT_IMAGE_ID_PATTERN);
    }
    for (const bad of ['../x', 'AAAAAAAAAAAAAAAA', 'a'.repeat(15), 'a'.repeat(17), '']) {
      expect(CERT_IMAGE_ID_PATTERN.test(bad)).toBe(false);
    }
  });
});

describe('stored list', () => {
  const seven = Array.from({ length: 7 }, (_, i) => entry(String(i).repeat(16)));

  it.each([
    ['nothing', null],
    ['bad JSON', 'not json'],
    ['an object', '{}'],
    ['a bad id', JSON.stringify([entry('../x')])],
    ['a missing caption', JSON.stringify([{ id: ID_A, width: 1, height: 1 }])],
    ['width 0', JSON.stringify([{ ...entry(ID_A), width: 0 }])],
    ['width 1601', JSON.stringify([{ ...entry(ID_A), width: 1601 }])],
    ['seven entries', JSON.stringify(seven)],
  ])('shows no images for %s', (_name, stored) => {
    expect(parseStoredCertImages(stored)).toEqual([]);
  });

  it('round-trips a valid list', () => {
    const list = [entry(ID_A), entry(ID_B)];
    expect(parseStoredCertImages(JSON.stringify(list))).toEqual(list);
  });
});

describe('list sent by the admin page', () => {
  const item = (id: string, caption = 'Caption') => ({ id, caption });

  it.each([
    ['a bad id', { items: [item('nope')], removed: [] }],
    ['a duplicate id', { items: [item(ID_A), item(ID_A)], removed: [] }],
    ['an id both kept and removed', { items: [item(ID_A)], removed: [ID_A] }],
    ['a long caption', { items: [item(ID_A, 'a'.repeat(121))], removed: [] }],
    ['seven items', { items: Array.from({ length: 7 }, (_, i) => item(String(i).repeat(16))), removed: [] }],
    ['a bad removed id', { items: [], removed: ['settings'] }],
    ['too many removed ids', { items: [], removed: Array.from({ length: 51 }, () => ID_A) }],
    ['a missing removed list', { items: [] }],
  ])('rejects %s', (_name, input) => {
    expect(validateCertImageList(input).ok).toBe(false);
  });

  it('counts the image about to be added', () => {
    const items = Array.from({ length: 6 }, (_, i) => item(String(i).repeat(16)));
    expect(validateCertImageList({ items, removed: [] }).ok).toBe(true);
    expect(validateCertImageList({ items, removed: [] }, 1).ok).toBe(false);
  });
});

describe('saving', () => {
  it('keeps both images from two uploads while the list read is stale', async () => {
    const store = fakeKv([], { staleList: true });
    const first = await post(store.kv, [], 'First');
    const second = await post(store.kv, first.body.items, 'Second');
    expect(second.status).toBe(201);
    expect(store.list().map((image) => image.caption)).toEqual(['First', 'Second']);
    for (const image of store.list()) {
      expect(store.data.has(certImageKey(image.id))).toBe(true);
    }
  });

  it('reorders and takes sizes from the image itself', async () => {
    const tall = { ...entry(ID_B), width: 300, height: 900 };
    const store = fakeKv([entry(ID_A), tall, entry(ID_C)]);
    const items = [ID_C, ID_A, ID_B].map((id) => ({ id, caption: 'New', width: 1, height: 1 }));
    expect((await put(store.kv, items)).status).toBe(200);
    expect(store.list().map((image) => image.id)).toEqual([ID_C, ID_A, ID_B]);
    expect(store.list()[2]).toEqual({ ...tall, caption: 'New' });
  });

  it('deletes removed bytes even when the list read is stale', async () => {
    const store = fakeKv([], { staleList: true });
    const added = await post(store.kv, [], 'First');
    const id = added.body.items[0]?.id ?? '';
    expect((await put(store.kv, [], [id])).status).toBe(200);
    expect(store.data.has(certImageKey(id))).toBe(false);
    expect(store.list()).toEqual([]);
  });

  it.each(['POST', 'PUT'])('answers 409 to a %s that does not know a stored image, changing nothing', async (method) => {
    const store = fakeKv([entry(ID_A), entry(ID_B), entry(ID_C)]);
    const before = new Map(store.data);
    const known = [entry(ID_B)];
    const result =
      method === 'POST' ? await post(store.kv, known, 'New', [ID_C]) : await put(store.kv, known, [ID_C]);
    expect(result).toMatchObject({
      status: 409,
      body: { error: 'The images changed since this page was opened. Wait a minute, then reload this page.' },
    });
    expect(store.data).toEqual(before);
  });

  it('accepts a second save after a removal while the stored list is stale', async () => {
    const store = fakeKv([entry(ID_A), entry(ID_B)], { staleList: true });
    const kept = [{ id: ID_B, caption: 'B' }];
    expect((await put(store.kv, kept, [ID_A])).status).toBe(200);
    expect((await put(store.kv, kept, [ID_A])).status).toBe(200);
    expect(store.data.has(certImageKey(ID_A))).toBe(false);
    expect(store.data.has(certImageKey(ID_B))).toBe(true);
  });

  it('refuses an image that no longer exists, without writing', async () => {
    const store = fakeKv([entry(ID_A)]);
    const result = await put(store.kv, [{ id: ID_B, caption: 'B' }]);
    expect(result).toMatchObject({ status: 400, body: { error: 'An image is no longer available. Reload this page.' } });
    expect(store.list()).toEqual([entry(ID_A)]);
  });

  it('refuses a seventh image before writing bytes', async () => {
    const six = Array.from({ length: 6 }, (_, i) => entry(String(i).repeat(16)));
    const store = fakeKv(six);
    const size = store.data.size;
    expect((await post(store.kv, six, 'Seventh')).status).toBe(400);
    expect(store.data.size).toBe(size);
  });

  it('refuses an oversized body without a Content-Length', async () => {
    const store = fakeKv();
    const request = new Request('https://x.test/api/admin/cert-images', {
      method: 'POST',
      headers: { 'Content-Type': 'multipart/form-data; boundary=x' },
      body: new Uint8Array(PHOTO_MAX_BYTES + 16 * 1024 + 1),
    });
    expect((await call(onRequestPost, request, store.kv)).status).toBe(413);
    expect(store.data.size).toBe(0);
  });
});

describe('public image route', () => {
  const fetchImage = async (id: string, kv: unknown) =>
    (await getImage({ params: { id }, env: { PORTFOLIO_KV: kv } } as unknown as Parameters<
      typeof getImage
    >[0])) as unknown as Response;

  it('serves a stored image with locked-down headers', async () => {
    const response = await fetchImage(ID_A, fakeKv([entry(ID_A)]).kv);
    expect(response.headers.get('Content-Type')).toBe('image/png');
    expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(response.headers.get('Content-Security-Policy')).toBe("default-src 'none'");
  });

  it.each(['settings', '../photo', ID_B])('returns 404 for %s', async (id) => {
    expect((await fetchImage(id, fakeKv([entry(ID_A)]).kv)).status).toBe(404);
  });
});

describe('public page', () => {
  const noPhoto = { hasPhoto: false, photoVersion: '' };

  it('has no certification edit without images', () => {
    expect(certImageEdits([])).toEqual([]);
    const edits = buildEdits(emptyContent(), { ...DEFAULT_SETTINGS }, noPhoto, []);
    expect(edits.some((edit) => edit.selector.includes('certification'))).toBe(false);
  });

  it('escapes captions and sets the size', () => {
    const [edit] = certImageEdits([entry(ID_A, '<script>alert(1)</script>"')]);
    expect(edit).toMatchObject({ kind: 'append', selector: 'section#certification .wrap' });
    const markup = edit && 'markup' in edit ? edit.markup : '';
    expect(markup).toContain('&lt;script&gt;');
    expect(markup).toContain('&quot;');
    expect(markup).not.toContain('<script');
    expect(markup).toContain('width="800" height="600" loading="lazy"');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('keeps other edits when the image list cannot be read', async () => {
    const selectors: string[] = [];
    vi.stubGlobal(
      'HTMLRewriter',
      class {
        on(selector: string) {
          selectors.push(selector);
          return this;
        }
        transform(page: Response) {
          return page;
        }
      },
    );
    const { kv } = fakeKv();
    const broken = {
      ...kv,
      get: (key: string) => (key === KV_KEYS.certImages ? Promise.reject(new Error('down')) : kv.get(key)),
    };
    await onRequest({
      request: new Request('https://x.test/'),
      env: { PORTFOLIO_KV: broken },
      next: () => Promise.resolve(new Response('<html></html>')),
    } as unknown as Parameters<typeof onRequest>[0]);
    expect(selectors).toContain('[data-slot="arn"]');
    expect(selectors).not.toContain('section#certification .wrap');
  });
});

describe('certificate resize', () => {
  it('caps the long edge without cropping or enlarging', () => {
    expect(fitBox(3200, 2400, 1600)).toEqual({ width: 1600, height: 1200 });
    expect(fitBox(2400, 3200, 1600)).toEqual({ width: 1200, height: 1600 });
    expect(fitBox(800, 600, 1600)).toEqual({ width: 800, height: 600 });
    expect(fitBox(5000, 1, 1600).height).toBe(1);
  });
});
