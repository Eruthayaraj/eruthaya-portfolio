import { JSON_MAX_BYTES, STATUS } from '../../../server/constants';
import { error, json, readJson } from '../../../server/http';
import { readPhotoState } from '../../../server/photo';
import { loadSettings, saveSettings, validateSettings } from '../../../server/settings';
import type { Env } from '../../../server/types';

export const onRequestGet: PagesFunction<Env> = async ({ env }) => {
  const [settings, photo] = await Promise.all([loadSettings(env.PORTFOLIO_KV), readPhotoState(env.PORTFOLIO_KV)]);
  return json({ ...settings, ...photo });
};

export const onRequestPut: PagesFunction<Env> = async ({ request, env }) => {
  const result = validateSettings(await readJson(request, JSON_MAX_BYTES));
  if (!result.ok) {
    return error(result.message, STATUS.badRequest, result.field);
  }
  const settings = await saveSettings(env.PORTFOLIO_KV, result.value);
  return json({ ...settings, ...(await readPhotoState(env.PORTFOLIO_KV)) });
};
