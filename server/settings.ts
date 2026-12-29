/** Settings schema, validation and KV persistence. */
import { DEFAULT_SETTINGS, EMAIL_MAX_LENGTH, KV_KEYS, PATTERNS, WHATSAPP_DIGITS } from './constants';
import type { Settings } from './types';

type FieldName = keyof Settings;

export const digitsOf = (value: string): string => value.replace(/[^0-9]/g, '');

function isWhatsappNumber(value: string): boolean {
  if (value === '') {
    return true;
  }
  const { length } = digitsOf(value);
  return PATTERNS.whatsapp.test(value) && length >= WHATSAPP_DIGITS.min && length <= WHATSAPP_DIGITS.max;
}

const VALIDATORS: Record<FieldName, { test: (value: string) => boolean; message: string }> = {
  arn: {
    test: (value) => PATTERNS.arn.test(value),
    message: 'ARN must be up to 10 digits, without the "ARN-" prefix.',
  },
  email: {
    test: (value) => value.length <= EMAIL_MAX_LENGTH && PATTERNS.email.test(value),
    message: 'Enter a valid email address.',
  },
  phone: {
    test: (value) => PATTERNS.phone.test(value),
    message: 'Phone must be 7 to 20 characters: digits, spaces, +, ( ) or -.',
  },
  whatsapp: {
    test: isWhatsappNumber,
    message: 'WhatsApp number needs 8 to 15 digits, with the country code. Leave it empty to remove the button.',
  },
};

export type Validation =
  | { ok: true; value: Partial<Settings> }
  | { ok: false; field: string; message: string };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isField = (name: string): name is FieldName => Object.hasOwn(VALIDATORS, name);

export function validateSettings(input: unknown): Validation {
  if (!isRecord(input)) {
    return { ok: false, field: 'body', message: 'Expected a JSON object.' };
  }
  const value: Partial<Settings> = {};
  for (const [name, raw] of Object.entries(input)) {
    if (!isField(name)) {
      return { ok: false, field: name.slice(0, 40), message: 'Unknown field.' };
    }
    if (typeof raw !== 'string' || !VALIDATORS[name].test(raw)) {
      return { ok: false, field: name, message: VALIDATORS[name].message };
    }
    value[name] = raw;
  }
  return { ok: true, value };
}

/** Anything missing or invalid in storage falls back to the default. */
export function parseStoredSettings(stored: string | null): Settings {
  const settings: Settings = { ...DEFAULT_SETTINGS };
  let data: unknown = null;
  try {
    data = stored ? JSON.parse(stored) : null;
  } catch {
    return settings;
  }
  if (isRecord(data)) {
    for (const name of Object.keys(VALIDATORS) as FieldName[]) {
      const raw = data[name];
      if (typeof raw === 'string' && VALIDATORS[name].test(raw)) {
        settings[name] = raw;
      }
    }
  }
  return settings;
}

export async function loadSettings(kv: KVNamespace): Promise<Settings> {
  return parseStoredSettings(await kv.get(KV_KEYS.settings));
}

export async function saveSettings(kv: KVNamespace, changes: Partial<Settings>): Promise<Settings> {
  const next: Settings = { ...(await loadSettings(kv)), ...changes };
  await kv.put(KV_KEYS.settings, JSON.stringify(next));
  return next;
}
