import { describe, expect, it } from 'vitest';
import { PHOTO_MAX_BYTES } from '../server/constants';
import { checkUpload } from '../server/upload';

const text = (value: string): Uint8Array => new TextEncoder().encode(value);
const JPEG = Uint8Array.of(0xff, 0xd8, 0xff, 0xe0, 0x00);
const PNG = Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00);
const WEBP = Uint8Array.of(0x52, 0x49, 0x46, 0x46, 0x24, 0, 0, 0, 0x57, 0x45, 0x42, 0x50);

describe('checkUpload', () => {
  it.each([
    ['image/jpeg', JPEG],
    ['image/png', PNG],
    ['image/webp', WEBP],
  ])('accepts real %s bytes', (type, bytes) => {
    expect(checkUpload(bytes, type)).toEqual({ ok: true, type });
  });

  it.each([
    ['SVG', text('<svg xmlns="http://www.w3.org/2000/svg"></svg>'), 'image/svg+xml'],
    ['SVG posing as PNG', text('<svg></svg>'), 'image/png'],
    ['GIF', text('GIF89a'), 'image/gif'],
    ['HTML', text('<!doctype html><script></script>'), 'image/jpeg'],
    ['empty body', new Uint8Array(0), 'image/png'],
    ['mismatched content type', PNG, 'image/jpeg'],
    ['missing content type', PNG, null],
  ])('rejects %s with 415', (_name, bytes, type) => {
    expect(checkUpload(bytes, type)).toMatchObject({ ok: false, status: 415 });
  });

  it('accepts exactly 2 MB and rejects one byte more', () => {
    const atLimit = new Uint8Array(PHOTO_MAX_BYTES);
    atLimit.set(PNG);
    expect(checkUpload(atLimit, 'image/png').ok).toBe(true);
    const over = new Uint8Array(PHOTO_MAX_BYTES + 1);
    over.set(PNG);
    expect(checkUpload(over, 'image/png')).toMatchObject({ ok: false, status: 413 });
  });
});
