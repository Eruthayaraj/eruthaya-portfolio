/** Validates editable content, both on save and again when it is read back from storage. */
import {
  LIMITS,
  SCORE_PATTERN,
  SECTION_ID_PATTERN,
  SECTION_TYPES,
  SLOT_NAMES,
  TEXT_SLOTS,
  type Content,
  type Section,
  type SectionType,
  type SlotName,
} from '../shared/content';
import { KV_KEYS } from './constants';

export type ContentCheck =
  | { ok: true; value: Content }
  | { ok: false; field: string; message: string };

class Invalid extends Error {
  constructor(
    readonly field: string,
    message: string,
  ) {
    super(message);
  }
}

// Every control character except the newline.
const CONTROL_CHARS = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u2028\u2029]/g;

export function cleanText(value: string, multiline: boolean): string {
  const unified = value.replace(/\r\n?/g, '\n').replace(/\t/g, ' ');
  const lines = multiline ? unified : unified.replace(/\n+/g, ' ');
  return lines.replace(CONTROL_CHARS, '').trim();
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function record(value: unknown, field: string, allowed: readonly string[]): Record<string, unknown> {
  if (!isRecord(value)) {
    throw new Invalid(field, 'This part has the wrong shape.');
  }
  const unknown = Object.keys(value).find((key) => !allowed.includes(key));
  if (unknown !== undefined) {
    throw new Invalid(`${field}.${unknown.slice(0, 40)}`, 'Unknown field.');
  }
  return value;
}

function list(value: unknown, field: string, min: number, max: number): unknown[] {
  if (!Array.isArray(value)) {
    throw new Invalid(field, 'Expected a list.');
  }
  if (value.length < min) {
    throw new Invalid(field, 'Add at least one item, or delete this section.');
  }
  if (value.length > max) {
    throw new Invalid(field, `You can have at most ${max} of these.`);
  }
  return value as unknown[];
}

interface TextRule {
  readonly max: number;
  readonly required?: boolean;
  readonly multiline?: boolean;
}

function text(value: unknown, field: string, rule: TextRule): string {
  if (value === undefined && !rule.required) {
    return '';
  }
  if (typeof value !== 'string') {
    throw new Invalid(field, 'This needs to be text.');
  }
  const cleaned = cleanText(value, rule.multiline ?? false);
  if (rule.required && cleaned === '') {
    throw new Invalid(field, 'Please fill this in.');
  }
  if (cleaned.length > rule.max) {
    throw new Invalid(field, `This is too long. Use ${rule.max} characters or fewer.`);
  }
  return cleaned;
}

function texts(value: unknown): Content['texts'] {
  const source = record(value, 'texts', SLOT_NAMES);
  const result: Content['texts'] = {};
  for (const name of Object.keys(source) as SlotName[]) {
    const { max, multiline } = TEXT_SLOTS[name];
    const field = `texts.${name}`;
    const cleaned = text(source[name], field, { max, multiline });
    if (name === 'certScore' && cleaned !== '' && !SCORE_PATTERN.test(cleaned)) {
      throw new Invalid(field, 'Enter a whole number from 0 to 100.');
    }
    // An empty slot means "use the original".
    if (cleaned !== '') {
      result[name] = cleaned;
    }
  }
  return result;
}

const SECTION_KEYS: Readonly<Record<SectionType, readonly string[]>> = {
  text: ['id', 'type', 'title', 'visible', 'body'],
  certificates: ['id', 'type', 'title', 'visible', 'items'],
  faq: ['id', 'type', 'title', 'visible', 'items'],
};

const isSectionType = (value: unknown): value is SectionType =>
  (SECTION_TYPES as readonly unknown[]).includes(value);

function section(value: unknown, field: string): Section {
  const type = isRecord(value) ? value.type : undefined;
  if (!isSectionType(type)) {
    throw new Invalid(`${field}.type`, 'Unknown kind of section.');
  }
  const source = record(value, field, SECTION_KEYS[type]);
  const { id, visible } = source;
  if (typeof id !== 'string' || !SECTION_ID_PATTERN.test(id)) {
    throw new Invalid(`${field}.id`, 'This section has a broken id. Delete it and add it again.');
  }
  if (typeof visible !== 'boolean') {
    throw new Invalid(`${field}.visible`, 'Choose whether the section is shown.');
  }
  const title = text(source.title, `${field}.title`, { max: LIMITS.sectionTitle, required: true });
  const base = { id, title, visible };

  if (type === 'text') {
    const body = text(source.body, `${field}.body`, { max: LIMITS.textBody, required: true, multiline: true });
    return { ...base, type, body };
  }
  if (type === 'certificates') {
    const items = list(source.items, `${field}.items`, 1, LIMITS.certificateItems).map((raw, index) => {
      const path = `${field}.items.${index}`;
      const item = record(raw, path, ['title', 'date', 'description']);
      return {
        title: text(item.title, `${path}.title`, { max: LIMITS.certificateTitle, required: true }),
        date: text(item.date, `${path}.date`, { max: LIMITS.certificateDate }),
        description: text(item.description, `${path}.description`, {
          max: LIMITS.certificateDescription,
          multiline: true,
        }),
      };
    });
    return { ...base, type, items };
  }
  const items = list(source.items, `${field}.items`, 1, LIMITS.faqItems).map((raw, index) => {
    const path = `${field}.items.${index}`;
    const item = record(raw, path, ['question', 'answer']);
    return {
      question: text(item.question, `${path}.question`, { max: LIMITS.faqQuestion, required: true }),
      answer: text(item.answer, `${path}.answer`, { max: LIMITS.faqAnswer, required: true, multiline: true }),
    };
  });
  return { ...base, type, items };
}

function parse(input: unknown): Content {
  const source = record(input, 'content', ['texts', 'strengths', 'sections']);
  const result: Content = { texts: texts(source.texts ?? {}), sections: [] };
  if (source.strengths !== undefined) {
    result.strengths = list(source.strengths, 'strengths', 0, LIMITS.strengths).map((item, index) =>
      text(item, `strengths.${index}`, { max: LIMITS.strength, required: true }),
    );
  }
  const ids = new Set<string>();
  result.sections = list(source.sections ?? [], 'sections', 0, LIMITS.sections).map((raw, index) => {
    const parsed = section(raw, `sections.${index}`);
    if (ids.has(parsed.id)) {
      throw new Invalid(`sections.${index}.id`, 'Two sections share an id. Delete one and add it again.');
    }
    ids.add(parsed.id);
    return parsed;
  });
  return result;
}

export function validateContent(input: unknown): ContentCheck {
  try {
    return { ok: true, value: parse(input) };
  } catch (failure) {
    if (failure instanceof Invalid) {
      return { ok: false, field: failure.field, message: failure.message };
    }
    throw failure;
  }
}

export const emptyContent = (): Content => ({ texts: {}, sections: [] });

/** Nothing stored means no edits; null means what is stored cannot be trusted. */
export function parseStoredContent(stored: string | null): Content | null {
  if (stored === null) {
    return emptyContent();
  }
  try {
    const result = validateContent(JSON.parse(stored) as unknown);
    return result.ok ? result.value : null;
  } catch {
    return null;
  }
}

export async function loadContent(kv: KVNamespace): Promise<Content | null> {
  return parseStoredContent(await kv.get(KV_KEYS.content));
}

export async function saveContent(kv: KVNamespace, content: Content): Promise<void> {
  await kv.put(KV_KEYS.content, JSON.stringify(content));
}
