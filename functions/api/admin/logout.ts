import { clearedSessionCookie } from '../../../server/auth';
import { empty } from '../../../server/http';
import type { Env } from '../../../server/types';

export const onRequestPost: PagesFunction<Env> = async () => empty({ 'Set-Cookie': clearedSessionCookie() });
