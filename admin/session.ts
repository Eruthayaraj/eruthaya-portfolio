/** Talking to the server, status messages and the log-in box. */
import { element } from './dom';

export const MESSAGES: Readonly<Record<number, string>> = {
  404: 'The editing page is not switched on yet. See START-HERE, part 3.',
  429: 'Too many attempts. Try again in 15 minutes.',
  413: 'That is too large to save.',
  415: 'That picture type is not accepted.',
};

const status = element<HTMLElement>('[data-status]');
const loginForm = element<HTMLFormElement>('[data-login]');
const panel = element<HTMLElement>('[data-panel]');

export const say = (message: string): void => {
  status.textContent = message;
  if (message) {
    status.scrollIntoView({ block: 'nearest' });
  }
};

export const request = (url: string, init: RequestInit = {}): Promise<Response> =>
  fetch(url, { ...init, credentials: 'same-origin' });

/** Only hides the editor, so anything typed stays in it. */
export function showLogin(message = ''): void {
  panel.hidden = true;
  loginForm.hidden = false;
  say(message);
}

export function showPanel(): void {
  loginForm.hidden = true;
  panel.hidden = false;
}

export interface Problem {
  message: string;
  field: string;
}

export async function readProblem(response: Response): Promise<Problem> {
  const body = (await response.json().catch(() => null)) as { error?: unknown; field?: unknown } | null;
  const detail = typeof body?.error === 'string' ? body.error : 'Something went wrong.';
  return {
    message: response.status === 400 ? detail : (MESSAGES[response.status] ?? detail),
    field: typeof body?.field === 'string' ? body.field : '',
  };
}

/** Reports a failed response; an expired session returns to the log-in box. */
export async function fail(response: Response): Promise<Problem | null> {
  if (response.status === 401) {
    showLogin('You have been logged out. Log in again; what you typed is still here.');
    return null;
  }
  const problem = await readProblem(response);
  say(problem.message);
  return problem;
}

export async function readVersion(response: Response): Promise<string> {
  const body = (await response.json()) as { photoVersion?: unknown };
  return typeof body.photoVersion === 'string' ? body.photoVersion : '';
}

/** Disables the control while working and reports network failures. */
export async function run(control: HTMLElement | null, task: () => Promise<void>): Promise<void> {
  control?.setAttribute('disabled', '');
  try {
    await task();
  } catch {
    say('Could not reach the server. Check your internet and try again.');
  } finally {
    control?.removeAttribute('disabled');
  }
}
