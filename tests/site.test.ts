import { describe, expect, it } from 'vitest';
import html from '../index.html?raw';
import headersFile from '../public/_headers?raw';
import { squareCrop } from '../admin/crop';
import { hasRiskyWords, toContent, toDraft } from '../admin/draft';
import { assertSafe, isForbiddenEntry, secretValues } from '../scripts/rules.mjs';
import { SECURITY_HEADERS } from '../server/constants';
import { DEFAULT_STRENGTHS, DEFAULT_TEXTS, SLOT_NAMES, type ContentDefaults } from '../shared/content';

const decode = (value: string): string => value.replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

describe('defaults match the built page', () => {
  it.each(SLOT_NAMES)('%s', (name) => {
    const found = [...html.matchAll(new RegExp(`data-text="${name}"[^>]*>([^<]*)<`, 'g'))];
    expect(found.length).toBeGreaterThan(0);
    for (const match of found) {
      expect(decode(match[1] ?? '')).toBe(DEFAULT_TEXTS[name]);
    }
  });

  it('strengths', () => {
    const list = /data-slot="strengths">([\s\S]*?)<\/ul>/.exec(html)?.[1] ?? '';
    expect([...list.matchAll(/<li>([^<]*)<\/li>/g)].map((match) => decode(match[1] ?? ''))).toEqual(DEFAULT_STRENGTHS);
  });
});

it('sends the same security headers as _headers', () => {
  const block = headersFile.replace(/\r/g, '').split('\n/')[0] ?? '';
  const listed = Object.fromEntries(
    block
      .split('\n')
      .filter((line) => line.startsWith('  '))
      .map((line) => [line.slice(0, line.indexOf(':')).trim(), line.slice(line.indexOf(':') + 1).trim()]),
  );
  expect(listed).toEqual(SECURITY_HEADERS);
});

describe('photo crop', () => {
  it('centres a square and caps the size', () => {
    expect(squareCrop(4000, 3000)).toEqual({ sx: 500, sy: 0, side: 3000, size: 1000 });
    expect(squareCrop(3000, 4001)).toEqual({ sx: 0, sy: 500, side: 3000, size: 1000 });
  });

  it('never enlarges a small picture', () => {
    expect(squareCrop(300, 500)).toEqual({ sx: 0, sy: 100, side: 300, size: 300 });
  });
});

describe('admin draft', () => {
  const defaults: ContentDefaults = { texts: DEFAULT_TEXTS, strengths: DEFAULT_STRENGTHS };

  it('stores nothing when nothing changed', () => {
    const draft = toDraft({ texts: {}, sections: [] }, defaults);
    expect(toContent(draft, defaults)).toEqual({ texts: {}, sections: [] });
  });

  it('stores changes, and an empty strengths list when all lines are removed', () => {
    const draft = toDraft({ texts: {}, sections: [] }, defaults);
    draft.texts.degree = 'MBA';
    draft.strengths = '\n  \n';
    expect(toContent(draft, defaults)).toEqual({ texts: { degree: 'MBA' }, strengths: [], sections: [] });
  });

  it('spots words that sound like a promise', () => {
    const content = (body: string) => ({
      texts: {},
      sections: [{ id: 'a', type: 'text' as const, title: 't', visible: true, body }],
    });
    for (const risky of ['Guaranteed growth', 'assured', 'Risk-Free', 'double your money', 'BEST RETURNS']) {
      expect(hasRiskyWords(content(risky))).toBe(true);
    }
    expect(hasRiskyWords(content('Returns can vary.'))).toBe(false);
  });
});

describe('packaging exclusions', () => {
  it.each([
    '.dev.vars',
    'website-code/.dev.vars',
    'website-code/node_modules/x.js',
    'dist/index.html',
    'website-code/.wrangler/state',
    '.claude/launch.json',
    '.ai/plans/a.md',
    'release/a.zip',
    'a\\b',
    '../a',
  ])('refuses %s', (name) => {
    expect(isForbiddenEntry(name)).toBe(true);
  });

  it('allows the example file and refuses content holding a local secret', () => {
    expect(isForbiddenEntry('website-code/.dev.vars.example')).toBe(false);
    const secrets = secretValues('A=abcdefgh-1\nB="short"\n');
    expect(secrets).toEqual(['abcdefgh-1']);
    expect(() => assertSafe([{ name: 'a.txt', data: 'x abcdefgh-1 y' }], secrets)).toThrow();
    expect(() => assertSafe([{ name: 'a.txt', data: 'clean' }], secrets)).not.toThrow();
  });
});
