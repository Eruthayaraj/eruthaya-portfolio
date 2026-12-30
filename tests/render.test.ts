import { describe, expect, it } from 'vitest';
import { buildEdits, escapeHtml, paragraphs, renderSections } from '../server/render';
import type { Section } from '../shared/content';

const ATTACK = `<script>alert("x")</script> '&`;
const settings = { arn: '', email: 'a@b.co', phone: '+91 90252 09068', whatsapp: '+91 90252 09068' };
const noPhoto = { hasPhoto: false, photoVersion: '' };

describe('escaping', () => {
  it('escapes the five special characters', () => {
    expect(escapeHtml(ATTACK)).toBe('&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &#39;&amp;');
  });

  it('keeps user text inert in every part of every section type', () => {
    const sections: Section[] = [
      { id: 'a', type: 'text', title: ATTACK, visible: true, body: ATTACK },
      {
        id: 'b',
        type: 'certificates',
        title: ATTACK,
        visible: true,
        items: [{ title: ATTACK, date: ATTACK, description: ATTACK }],
      },
      { id: 'c', type: 'faq', title: ATTACK, visible: true, items: [{ question: ATTACK, answer: ATTACK }] },
    ];
    const html = renderSections(sections);
    expect(html).not.toContain('<script');
    expect(html).not.toContain('alert("');
    expect(html).toContain('&lt;script&gt;');
  });

  it('passes slot text as plain text even when it asks to be HTML', () => {
    const value = '{html:true}<img src=x onerror=alert(1)>';
    const edits = buildEdits({ texts: { heroIntro: value }, sections: [] }, settings, noPhoto, []);
    expect(edits).toContainEqual({ kind: 'text', selector: '[data-text="heroIntro"]', value });
    expect(edits.some((edit) => edit.kind === 'inner' || edit.kind === 'before')).toBe(false);
  });
});

describe('page edits', () => {
  it('splits paragraphs and line breaks', () => {
    expect(paragraphs('a\nb\n\nc')).toBe('<p>a<br>b</p><p>c</p>');
  });

  it('leaves hidden sections out and gives headings unique ids', () => {
    const html = renderSections([
      { id: 'one', type: 'text', title: 'Shown', visible: true, body: 'x' },
      { id: 'two', type: 'text', title: 'Secret', visible: false, body: 'y' },
    ]);
    expect(html).toContain('<h2 id="section-one"');
    expect(html).toContain('aria-labelledby="section-one"');
    expect(html).not.toContain('Secret');
  });

  it('keeps, replaces or removes the strengths list', () => {
    const selector = '[data-slot="strengths"]';
    const edits = (strengths?: string[]) =>
      buildEdits({ texts: {}, sections: [], strengths }, settings, noPhoto, []).filter((edit) => edit.selector === selector);
    expect(edits()).toEqual([]);
    expect(edits([])).toEqual([{ kind: 'remove', selector }]);
    expect(edits(['<b>'])).toEqual([{ kind: 'inner', selector, markup: '<li>&lt;b&gt;</li>' }]);
  });

  it('shows the ARN line and the photo only when there is one', () => {
    const plain = buildEdits({ texts: {}, sections: [] }, settings, noPhoto, []);
    expect(plain).toContainEqual({ kind: 'text', selector: '[data-slot="arn"]', value: 'ARN: to be updated' });
    expect(plain.some((edit) => edit.selector.includes('photo'))).toBe(false);
    const full = buildEdits({ texts: {}, sections: [] }, { ...settings, arn: '123456' }, {
      hasPhoto: true,
      photoVersion: '42',
    }, []);
    expect(JSON.stringify(full)).toContain('ARN-123456');
    expect(full).toContainEqual({
      kind: 'attribute',
      selector: '[data-slot="photo"] img',
      name: 'src',
      value: '/api/photo?v=42',
    });
  });
});
