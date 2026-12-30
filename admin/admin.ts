/** Admin page: log in, load, edit and save. */
import '@fontsource-variable/bricolage-grotesque/opsz.css';
import '@fontsource-variable/instrument-sans/wght.css';
import '../src/styles/tokens.css';
import '../src/styles/base.css';
import './admin.css';
import type { Content, ContentDefaults } from '../shared/content';
import { API } from '../src/constants';
import { initCertImages } from './certImages';
import { element } from './dom';
import { hasRiskyWords, toContent, toDraft, type Draft } from './draft';
import { initPhoto } from './photo';
import { initSections } from './sections';
import { fail, MESSAGES, request, run, say, showLogin, showPanel } from './session';
import { renderTextFields } from './textFields';

const CONTACT = ['email', 'phone', 'whatsapp', 'arn'] as const;
type Contact = Record<(typeof CONTACT)[number], string>;

const loginForm = element<HTMLFormElement>('[data-login]');
const editor = element<HTMLFormElement>('[data-editor]');
const stateLine = element<HTMLElement>('[data-state]');
const saveButton = element<HTMLButtonElement>('[data-save]');
const strengths = element<HTMLTextAreaElement>('#strengths');
const contactInput = (name: keyof Contact): HTMLInputElement => element<HTMLInputElement>(`#${name}`);

let defaults: ContentDefaults | null = null;
let draft: Draft | null = null;
let savedContact = '';
let savedContent = '';

const readContact = (): Contact =>
  Object.fromEntries(CONTACT.map((name) => [name, contactInput(name).value.trim()])) as Contact;

const readContent = (): Content | null => (draft && defaults ? toContent(draft, defaults) : null);

const contactChanged = (): boolean => draft !== null && JSON.stringify(readContact()) !== savedContact;
const contentChanged = (): boolean => draft !== null && JSON.stringify(readContent()) !== savedContent;
const unsaved = (): boolean => contactChanged() || contentChanged();

function refreshState(): void {
  stateLine.textContent = unsaved() ? 'You have changes that are not saved.' : 'No unsaved changes.';
}

const photo = initPhoto();
const certImages = initCertImages();
const sections = initSections(element('[data-sections]'), () => draft as Draft, refreshState);

/** Opens the group holding a rejected field and puts the cursor in it. */
function pointAt(path: string, message: string): void {
  const parts = path.split('.');
  let target: HTMLElement | null = null;
  while (!target && parts.length > 0) {
    const prefix = parts.join('.');
    target =
      editor.querySelector<HTMLElement>(`[data-path="${CSS.escape(prefix)}"]`) ??
      editor.querySelector<HTMLElement>(`[data-path^="${CSS.escape(prefix)}."]`);
    parts.pop();
  }
  if (!target) {
    return;
  }
  const group = target.closest('details');
  if (group) {
    group.open = true;
  }
  target.setAttribute('aria-invalid', 'true');
  const note = document.createElement('p');
  note.className = 'problem';
  note.textContent = message;
  target.after(note);
  target.focus();
  target.scrollIntoView({ block: 'center' });
}

function clearProblems(): void {
  editor.querySelectorAll('.problem').forEach((note) => note.remove());
  editor.querySelectorAll('[aria-invalid]').forEach((input) => input.removeAttribute('aria-invalid'));
}

async function load(): Promise<void> {
  const [settingsResponse, contentResponse] = await Promise.all([
    request(API.adminSettings),
    request(API.adminContent),
  ]);
  const failed = [settingsResponse, contentResponse].find((response) => !response.ok);
  if (failed) {
    if (failed.status === 401) {
      showLogin();
    } else {
      say(MESSAGES[failed.status] ?? 'Could not load your website. Reload the page to try again.');
    }
    return;
  }
  const settings = (await settingsResponse.json()) as Contact & { hasPhoto: boolean; photoVersion: string };
  const data = (await contentResponse.json()) as { content: Content; defaults: ContentDefaults };
  defaults = data.defaults;
  draft = toDraft(data.content, defaults);
  CONTACT.forEach((name) => {
    contactInput(name).value = settings[name];
  });
  strengths.value = draft.strengths;
  renderTextFields(element('[data-texts]'), draft, defaults, refreshState);
  sections.render();
  savedContact = JSON.stringify(readContact());
  savedContent = JSON.stringify(readContent());
  photo.showSaved(settings.hasPhoto ? settings.photoVersion : null);
  showPanel();
  refreshState();
  // Loaded last and reported in its own card, so a failure never blocks the editor.
  await certImages.load();
}

async function put(url: string, body: string): Promise<boolean> {
  const response = await request(url, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body });
  if (response.ok) {
    return true;
  }
  const problem = await fail(response);
  if (problem) {
    stateLine.textContent = `Not saved. ${problem.message}`;
    pointAt(problem.field, problem.message);
  } else {
    stateLine.textContent = 'Not saved yet. Log in, then press Save.';
  }
  return false;
}

async function save(): Promise<void> {
  const content = readContent();
  if (!content) {
    return;
  }
  if (!unsaved()) {
    stateLine.textContent = 'Nothing has changed, so there is nothing to save.';
    return;
  }
  if (
    hasRiskyWords(content) &&
    !window.confirm(
      'Your text has words that can sound like a promise of returns (for example "guaranteed" or "risk-free"). Mutual funds cannot promise returns. Save anyway?',
    )
  ) {
    return;
  }
  clearProblems();
  say('');
  stateLine.textContent = 'Saving…';
  if (contactChanged()) {
    const contact = JSON.stringify(readContact());
    if (!(await put(API.adminSettings, contact))) {
      return;
    }
    savedContact = contact;
  }
  if (contentChanged()) {
    const body = JSON.stringify(content);
    if (!(await put(API.adminContent, body))) {
      return;
    }
    savedContent = body;
  }
  stateLine.textContent = 'Saved. The website can take up to a minute to update.';
}

editor.addEventListener('submit', (event) => {
  event.preventDefault();
  void run(saveButton, async () => {
    try {
      await save();
    } catch (failure) {
      stateLine.textContent = 'Not saved. Check your internet and try again.';
      throw failure;
    }
  });
});

CONTACT.forEach((name) => contactInput(name).addEventListener('input', refreshState));

const setStrengths = (value: string): void => {
  if (draft) {
    draft.strengths = value;
    refreshState();
  }
};
strengths.addEventListener('input', () => setStrengths(strengths.value));
element<HTMLButtonElement>('[data-reset-strengths]').addEventListener('click', () => {
  strengths.value = defaults?.strengths.join('\n') ?? '';
  setStrengths(strengths.value);
});

loginForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const password = element<HTMLInputElement>('#password');
  void run(loginForm.querySelector('button'), async () => {
    const response = await request(API.login, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: password.value }),
    });
    if (!response.ok) {
      say(response.status === 401 ? 'That password is not right.' : (MESSAGES[response.status] ?? 'Log in failed.'));
      return;
    }
    password.value = '';
    // After an expired session, keep what was typed instead of loading over it.
    if (draft && (unsaved() || photo.hasPending() || certImages.hasPending())) {
      showPanel();
      say('Logged in again. Your changes are still here; press Save to keep them.');
    } else {
      say('');
      await load();
    }
  });
});

element<HTMLButtonElement>('[data-logout]').addEventListener('click', (event) => {
  if (unsaved() && !window.confirm('You have changes that are not saved. Log out and lose them?')) {
    return;
  }
  void run(event.currentTarget as HTMLButtonElement, async () => {
    const response = await request(API.logout, { method: 'POST' });
    if (!response.ok) {
      await fail(response);
      return;
    }
    draft = null;
    showLogin('Logged out.');
  });
});

window.addEventListener('beforeunload', (event) => {
  if (unsaved() || photo.hasPending() || certImages.hasPending()) {
    event.preventDefault();
  }
});

void run(null, load);
