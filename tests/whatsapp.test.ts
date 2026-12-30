import { afterEach, describe, expect, it, vi } from 'vitest';
import { onRequest } from '../functions/index';
import html from '../index.html?raw';
import { DEFAULT_SETTINGS } from '../server/constants';
import { buildEdits, whatsappHref } from '../server/render';
import { parseStoredSettings, validateSettings } from '../server/settings';

const DEFAULT_LINK =
  "https://wa.me/919025209068?text=Hi%20Eruthaya%2C%20I'd%20like%20to%20know%20more%20about%20mutual%20funds.";
const noPhoto = { hasPhoto: false, photoVersion: '' };
const editsFor = (whatsapp: string) =>
  buildEdits({ texts: {}, sections: [] }, { ...DEFAULT_SETTINGS, whatsapp }, noPhoto, []);

describe('WhatsApp number', () => {
  it.each(['', '+91 90252 09068', '12345678', '(12) 3456789-012345'])('accepts "%s"', (whatsapp) => {
    expect(validateSettings({ whatsapp }).ok).toBe(true);
  });

  it.each(['1234567', '1234567890123456', 'abcdefghij', '+91 90252 09068?x=1', '   ', '+ () - - -'])(
    'rejects "%s"',
    (whatsapp) => {
      expect(validateSettings({ whatsapp })).toMatchObject({ ok: false, field: 'whatsapp' });
    },
  );

  it('uses the default for older stored settings and keeps a deliberate blank', () => {
    expect(parseStoredSettings('{"arn":"1"}').whatsapp).toBe(DEFAULT_SETTINGS.whatsapp);
    expect(parseStoredSettings('{"whatsapp":""}').whatsapp).toBe('');
  });

  it('builds a digits-only link with an encoded message', () => {
    expect(whatsappHref('+91 (90252) 09-068')).toBe(DEFAULT_LINK);
  });

  it('has the default link in the static page', () => {
    const links = [...html.matchAll(/data-link="whatsapp"[^>]*?href="([^"]*)"/g)].map((match) => match[1]);
    expect(links).toEqual([DEFAULT_LINK, DEFAULT_LINK]);
  });

  it('updates the links, or removes them when empty', () => {
    expect(editsFor('+44 7700 900123')).toContainEqual({
      kind: 'attribute',
      selector: '[data-link="whatsapp"]',
      name: 'href',
      value: whatsappHref('447700900123'),
    });
    expect(editsFor('')).toContainEqual({ kind: 'remove', selector: '[data-whatsapp]' });
    expect(editsFor('').some((edit) => edit.selector.includes('data-link="whatsapp"'))).toBe(false);
  });
});

describe('link preview addresses', () => {
  type Handlers = { element: (element: unknown) => void };

  /** Records what the page function writes; HTMLRewriter only exists on Cloudflare. */
  async function render(kv: unknown): Promise<Record<string, string>> {
    const written: Record<string, string> = {};
    vi.stubGlobal(
      'HTMLRewriter',
      class {
        private readonly rules: [string, Handlers][] = [];
        on(selector: string, handlers: Handlers) {
          this.rules.push([selector, handlers]);
          return this;
        }
        transform(page: Response) {
          for (const [selector, handlers] of this.rules) {
            handlers.element({
              setInnerContent: () => undefined,
              setAttribute: (name: string, value: string) => (written[`${selector} ${name}`] = value),
              removeAttribute: () => undefined,
              before: () => undefined,
              remove: () => undefined,
            });
          }
          return page;
        }
      },
    );
    await onRequest({
      request: new Request('https://example.pages.dev/?utm=1'),
      env: { PORTFOLIO_KV: kv },
      next: () => Promise.resolve(new Response('<html></html>')),
    } as unknown as Parameters<typeof onRequest>[0]);
    return written;
  }

  const absolute = {
    'meta[property="og:image"] content': 'https://example.pages.dev/og-image.png',
    'meta[name="twitter:image"] content': 'https://example.pages.dev/og-image.png',
    'meta[property="og:url"] content': 'https://example.pages.dev/',
  };

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('are absolute before storage is connected, and nothing else changes', async () => {
    expect(await render(undefined)).toEqual(absolute);
  });

  it('are absolute with storage connected', async () => {
    const kv = { get: () => Promise.resolve(null), getWithMetadata: () => Promise.resolve({ value: null, metadata: null }), list: () => Promise.resolve({ keys: [] }) };
    expect(await render(kv)).toMatchObject(absolute);
  });

  it('leaves the page untouched when storage fails', async () => {
    const broken = () => Promise.reject(new Error('down'));
    expect(await render({ get: broken, getWithMetadata: broken, list: broken })).toEqual({});
  });
});
