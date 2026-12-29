import { describe, expect, it } from 'vitest';
import { cleanText, parseStoredContent, validateContent } from '../server/content';
import { LIMITS, SLOT_NAMES, TEXT_SLOTS } from '../shared/content';

const textSection = { id: 's-1', type: 'text', title: 'Notes', visible: true, body: 'Hello' };

const rejected = (input: unknown): string => {
  const result = validateContent(input);
  return result.ok ? '' : result.field;
};

describe('validateContent', () => {
  it('accepts every section type', () => {
    const result = validateContent({
      texts: { heroTagline: ' New line ' },
      strengths: [],
      sections: [
        textSection,
        { id: 's-2', type: 'certificates', title: 'More', visible: false, items: [{ title: 'A' }] },
        { id: 's-3', type: 'faq', title: 'Ask', visible: true, items: [{ question: 'Q', answer: 'A' }] },
      ],
    });
    expect(result.ok && result.value.texts.heroTagline).toBe('New line');
    expect(result.ok && result.value.strengths).toEqual([]);
    expect(result.ok && result.value.sections).toHaveLength(3);
  });

  it('drops empty slots so the original text is used', () => {
    expect(validateContent({ texts: { degree: '   ' } })).toEqual({ ok: true, value: { texts: {}, sections: [] } });
  });

  it.each(SLOT_NAMES.filter((name) => name !== 'certScore'))('limits the length of %s', (name) => {
    const { max } = TEXT_SLOTS[name];
    expect(rejected({ texts: { [name]: 'a'.repeat(max) } })).toBe('');
    expect(rejected({ texts: { [name]: 'a'.repeat(max + 1) } })).toBe(`texts.${name}`);
  });

  it('accepts only whole scores from 0 to 100', () => {
    for (const good of ['0', '87', '100']) {
      expect(rejected({ texts: { certScore: good } })).toBe('');
    }
    for (const bad of ['101', '-1', '8.5', '087', 'abc']) {
      expect(rejected({ texts: { certScore: bad } })).toBe('texts.certScore');
    }
  });

  it('rejects unknown fields at every level', () => {
    expect(rejected({ extra: 1 })).toBe('content.extra');
    expect(rejected({ texts: { name: 'x' } })).toBe('texts.name');
    expect(rejected({ sections: [{ ...textSection, html: '<b>' }] })).toBe('sections.0.html');
    expect(
      rejected({
        sections: [{ id: 'a', type: 'faq', title: 't', visible: true, items: [{ question: 'q', answer: 'a', link: 1 }] }],
      }),
    ).toBe('sections.0.items.0.link');
  });

  it('rejects bad and duplicate ids, types and missing titles', () => {
    for (const id of ['', 'A', 'a b', 'x"y', 'a'.repeat(41)]) {
      expect(rejected({ sections: [{ ...textSection, id }] })).toBe('sections.0.id');
    }
    expect(rejected({ sections: [textSection, textSection] })).toBe('sections.1.id');
    expect(rejected({ sections: [{ ...textSection, type: 'html' }] })).toBe('sections.0.type');
    expect(rejected({ sections: [{ ...textSection, title: ' ' }] })).toBe('sections.0.title');
  });

  it('limits how many there can be', () => {
    const many = Array.from({ length: LIMITS.sections + 1 }, (_, i) => ({ ...textSection, id: `s-${i}` }));
    expect(rejected({ sections: many })).toBe('sections');
    expect(rejected({ strengths: Array(LIMITS.strengths + 1).fill('a') })).toBe('strengths');
    expect(rejected({ strengths: ['a', 'b'.repeat(LIMITS.strength + 1)] })).toBe('strengths.1');
    expect(rejected({ sections: [{ id: 'a', type: 'faq', title: 't', visible: true, items: [] }] })).toBe(
      'sections.0.items',
    );
  });

  it('strips control characters but keeps newlines where allowed', () => {
    expect(cleanText('a\u0000b\u0007\r\nc\u009f', true)).toBe('ab\nc');
    expect(cleanText('a\n\nb\tc', false)).toBe('a b c');
  });

  it('distrusts invalid stored data', () => {
    expect(parseStoredContent(null)).toEqual({ texts: {}, sections: [] });
    expect(parseStoredContent('{not json')).toBeNull();
    expect(parseStoredContent('{"texts":{"certScore":"999"}}')).toBeNull();
  });
});
