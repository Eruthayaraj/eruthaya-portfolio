import { loadContent, emptyContent, saveContent, validateContent } from '../../../server/content';
import { STATUS } from '../../../server/constants';
import { error, json, readLimited } from '../../../server/http';
import type { Env } from '../../../server/types';
import { CONTENT_MAX_BYTES, DEFAULT_STRENGTHS, DEFAULT_TEXTS } from '../../../shared/content';

export const onRequestGet: PagesFunction<Env> = async ({ env }) => {
  // Unreadable stored content shows as "no edits", so saving again repairs it.
  const content = (await loadContent(env.PORTFOLIO_KV)) ?? emptyContent();
  return json({ content, defaults: { texts: DEFAULT_TEXTS, strengths: DEFAULT_STRENGTHS } });
};

export const onRequestPut: PagesFunction<Env> = async ({ request, env }) => {
  const bytes = await readLimited(request, CONTENT_MAX_BYTES);
  if (!bytes) {
    return error('There is too much text on the page. Remove some and save again.', STATUS.tooLarge);
  }
  let body: unknown;
  try {
    body = JSON.parse(new TextDecoder().decode(bytes)) as unknown;
  } catch {
    return error('The page text could not be read.', STATUS.badRequest, 'content');
  }
  const result = validateContent(body);
  if (!result.ok) {
    return error(result.message, STATUS.badRequest, result.field);
  }
  await saveContent(env.PORTFOLIO_KV, result.value);
  return json({ content: result.value });
};
