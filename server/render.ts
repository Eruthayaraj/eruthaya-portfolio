/** Turns saved content and settings into a list of page edits. Pure, so it can be tested in Node. */
import { SLOT_NAMES, type Content, type Section } from '../shared/content';
import { API, ARN_TEXT } from '../src/constants';
import type { CertImageEntry } from './certImages';
import { LINK_PREVIEW_IMAGE_PATH, WHATSAPP_BASE_URL, WHATSAPP_MESSAGE } from './constants';
import type { PhotoState } from './photo';
import { digitsOf } from './settings';
import type { Settings } from './types';

export type Edit =
  | { kind: 'text'; selector: string; value: string }
  | { kind: 'attribute'; selector: string; name: string; value: string }
  | { kind: 'removeAttribute'; selector: string; name: string }
  /** `markup` is built here from escaped values only. */
  | { kind: 'inner' | 'before' | 'append'; selector: string; markup: string }
  | { kind: 'remove'; selector: string };

const ENTITIES: Readonly<Record<string, string>> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export const escapeHtml = (value: string): string => value.replace(/[&<>"']/g, (char) => ENTITIES[char] ?? char);

/** Blank lines split paragraphs; single newlines become line breaks. */
export function paragraphs(value: string): string {
  return value
    .split(/\n\s*\n/)
    .filter((block) => block.trim() !== '')
    .map((block) => `<p>${escapeHtml(block.trim()).replace(/\n/g, '<br>')}</p>`)
    .join('');
}

function sectionBody(section: Section): string {
  if (section.type === 'text') {
    return `<div class="custom__body">${paragraphs(section.body)}</div>`;
  }
  if (section.type === 'certificates') {
    const rows = section.items.map((item) => {
      const date = item.date ? `<p class="custom__date">${escapeHtml(item.date)}</p>` : '';
      const description = item.description ? `<div class="custom__desc">${paragraphs(item.description)}</div>` : '';
      return `<li><h3>${escapeHtml(item.title)}</h3>${date}${description}</li>`;
    });
    return `<ul class="custom__certs">${rows.join('')}</ul>`;
  }
  const rows = section.items.map(
    (item) =>
      `<details><summary>${escapeHtml(item.question)}</summary><div class="custom__answer">${paragraphs(item.answer)}</div></details>`,
  );
  return `<div class="custom__faq">${rows.join('')}</div>`;
}

export function renderSections(sections: readonly Section[]): string {
  return sections
    .filter((section) => section.visible)
    .map((section) => {
      const heading = `section-${escapeHtml(section.id)}`;
      return (
        `<section class="custom custom--${section.type}" aria-labelledby="${heading}">` +
        `<div class="wrap"><div class="custom__grid">` +
        `<h2 id="${heading}" data-reveal>${escapeHtml(section.title)}</h2>` +
        `${sectionBody(section)}</div></div></section>`
      );
    })
    .join('');
}

function contentEdits(content: Content): Edit[] {
  const edits: Edit[] = [];
  for (const name of SLOT_NAMES) {
    const value = content.texts[name];
    if (value) {
      edits.push({ kind: 'text', selector: `[data-text="${name}"]`, value });
    }
  }
  if (content.strengths) {
    const selector = '[data-slot="strengths"]';
    const items = content.strengths.map((item) => `<li>${escapeHtml(item)}</li>`).join('');
    edits.push(items ? { kind: 'inner', selector, markup: items } : { kind: 'remove', selector });
  }
  const sections = renderSections(content.sections);
  if (sections) {
    edits.push({ kind: 'before', selector: 'section#contact', markup: sections });
  }
  return edits;
}

export const whatsappHref = (number: string): string =>
  `${WHATSAPP_BASE_URL}${digitsOf(number)}?text=${encodeURIComponent(WHATSAPP_MESSAGE)}`;

function whatsappEdit(number: string): Edit {
  return number
    ? { kind: 'attribute', selector: '[data-link="whatsapp"]', name: 'href', value: whatsappHref(number) }
    : { kind: 'remove', selector: '[data-whatsapp]' };
}

/** Absolute addresses for link previews, built from whichever domain is being visited. */
export function linkPreviewEdits(origin: string): Edit[] {
  const content = (selector: string, value: string): Edit => ({ kind: 'attribute', selector, name: 'content', value });
  const image = `${origin}${LINK_PREVIEW_IMAGE_PATH}`;
  return [
    content('meta[property="og:image"]', image),
    content('meta[name="twitter:image"]', image),
    content('meta[property="og:url"]', `${origin}/`),
  ];
}

function settingsEdits(settings: Settings): Edit[] {
  const arn = settings.arn ? `${ARN_TEXT.registeredPrefix}${settings.arn}` : ARN_TEXT.empty;
  return [
    { kind: 'text', selector: '[data-slot="arn"]', value: arn },
    { kind: 'text', selector: '[data-slot="email"]', value: settings.email },
    { kind: 'attribute', selector: '[data-link="email"]', name: 'href', value: `mailto:${settings.email}` },
    { kind: 'text', selector: '[data-slot="phone"]', value: settings.phone },
    {
      kind: 'attribute',
      selector: '[data-link="phone"]',
      name: 'href',
      value: `tel:${settings.phone.replace(/[^+0-9]/g, '')}`,
    },
    whatsappEdit(settings.whatsapp),
  ];
}

function photoEdits({ hasPhoto, photoVersion }: PhotoState): Edit[] {
  if (!hasPhoto) {
    return [];
  }
  const image = '[data-slot="photo"] img';
  const source = photoVersion ? `/api/photo?v=${encodeURIComponent(photoVersion)}` : '/api/photo';
  return [
    { kind: 'attribute', selector: '[data-slot="photo"]', name: 'class', value: 'portrait has-photo' },
    { kind: 'attribute', selector: image, name: 'src', value: source },
    { kind: 'removeAttribute', selector: image, name: 'hidden' },
  ];
}

/** With no images there is no edit, so the section stays exactly as built. */
export function certImageEdits(entries: readonly CertImageEntry[]): Edit[] {
  if (entries.length === 0) {
    return [];
  }
  const items = entries.map((entry) => {
    const source = escapeHtml(`${API.certImage}${entry.id}`);
    const caption = escapeHtml(entry.caption);
    const size = `width="${escapeHtml(String(entry.width))}" height="${escapeHtml(String(entry.height))}"`;
    return (
      `<li><a class="cert__image-link" href="${source}" target="_blank" rel="noopener" data-cert-image>` +
      `<img src="${source}" alt="${caption}" ${size} loading="lazy" decoding="async"></a>` +
      `<p class="cert__caption">${caption}</p></li>`
    );
  });
  const markup = `<ul class="cert__images">${items.join('')}</ul>`;
  return [{ kind: 'append', selector: 'section#certification .wrap', markup }];
}

export function buildEdits(
  content: Content,
  settings: Settings,
  photo: PhotoState,
  certImages: readonly CertImageEntry[],
): Edit[] {
  return [...contentEdits(content), ...settingsEdits(settings), ...photoEdits(photo), ...certImageEdits(certImages)];
}
