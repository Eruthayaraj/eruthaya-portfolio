/** What is on screen, and how it becomes the saved content. Pure, so it can be tested. */
import { SLOT_NAMES, type Content, type ContentDefaults, type Section, type SlotName } from '../shared/content';

export interface Draft {
  texts: Record<SlotName, string>;
  strengths: string;
  sections: Section[];
}

export function toDraft(content: Content, defaults: ContentDefaults): Draft {
  const texts = { ...defaults.texts, ...content.texts };
  const strengths = (content.strengths ?? defaults.strengths).join('\n');
  return { texts, strengths, sections: structuredClone(content.sections) };
}

export const strengthLines = (value: string): string[] =>
  value
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '');

/** Only real changes are stored, so untouched text keeps following the built page. */
export function toContent(draft: Draft, defaults: ContentDefaults): Content {
  const texts: Content['texts'] = {};
  for (const name of SLOT_NAMES) {
    const value = draft.texts[name].trim();
    if (value !== '' && value !== defaults.texts[name]) {
      texts[name] = value;
    }
  }
  const content: Content = { texts, sections: draft.sections };
  const lines = strengthLines(draft.strengths);
  if (lines.join('\n') !== defaults.strengths.join('\n')) {
    content.strengths = lines;
  }
  return content;
}

const RISKY_WORDS = /guarantee|assured|risk[\s-]*free|double your money|best returns/i;

function strings(value: unknown): string[] {
  if (typeof value === 'string') {
    return [value];
  }
  return typeof value === 'object' && value !== null ? Object.values(value).flatMap(strings) : [];
}

export const hasRiskyWords = (content: Content): boolean => strings(content).some((value) => RISKY_WORDS.test(value));

export function newSectionId(): string {
  const random = crypto.getRandomValues(new Uint32Array(2));
  return `s-${[...random].map((part) => part.toString(36)).join('')}`;
}
