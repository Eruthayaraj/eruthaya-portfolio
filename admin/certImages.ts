/** Certificate images card: resize without cropping, caption, upload, reorder and remove. */
import { API, CERT_IMAGES } from '../src/constants';
import { fitBox } from './crop';
import { button, element, field, make } from './dom';
import { fail, request, run, say } from './session';

const UNREADABLE =
  'That file could not be opened here. PDFs are not accepted. Take a screenshot of the certificate and choose that.';
const NOT_LOADED = 'The certificate images could not be loaded. Reload the page to try again.';
const NOT_SAVED = 'You have image changes that are not saved.';
const FULL = `You have ${CERT_IMAGES.max} images, the most allowed. Remove one to add another.`;
const DELAY = 'The website can take up to a minute to update.';

interface Item {
  id: string;
  caption: string;
  width: number;
  height: number;
}

interface Prepared {
  blob: Blob;
  preview: string;
  width: number;
  height: number;
}

/** The whole certificate is kept. Redrawing also drops location and camera details. */
async function prepare(file: File): Promise<Prepared> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const { width, height } = fitBox(bitmap.width, bitmap.height, CERT_IMAGES.maxEdge);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) {
    throw new Error('No canvas');
  }
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, width, height);
  context.drawImage(bitmap, 0, 0, bitmap.width, bitmap.height, 0, 0, width, height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/jpeg', CERT_IMAGES.jpegQuality),
  );
  if (!blob) {
    throw new Error('No image');
  }
  // A data: URL keeps the preview inside the site's Content-Security-Policy.
  return { blob, preview: canvas.toDataURL('image/jpeg', CERT_IMAGES.jpegQuality), width, height };
}

const captioned = (items: readonly Item[]): { id: string; caption: string }[] =>
  items.map(({ id, caption }) => ({ id, caption }));

export interface CertImagesCard {
  load: () => Promise<void>;
  hasPending: () => boolean;
}

export function initCertImages(): CertImagesCard {
  const host = element<HTMLElement>('[data-cert-list]');
  const input = element<HTMLInputElement>('#cert-image');
  const inputLabel = element<HTMLLabelElement>('label[for="cert-image"]');
  const block = element<HTMLElement>('[data-cert-new]');
  const preview = element<HTMLImageElement>('[data-cert-preview]');
  const captionInput = element<HTMLInputElement>('#cert-caption');
  const upload = element<HTMLButtonElement>('[data-cert-upload]');
  const save = element<HTMLButtonElement>('[data-cert-save]');
  const state = element<HTMLElement>('[data-cert-state]');

  let items: Item[] = [];
  // Every id removed since the page opened: storage can still list one for a minute after saving.
  let removed: string[] = [];
  let savedRemovals: string[] = [];
  let pending: Prepared | null = null;
  let savedJson = '[]';
  let busy = false;

  const dirty = (): boolean => JSON.stringify(captioned(items)) !== savedJson;

  const refreshDirty = (): void => {
    const changed = dirty();
    save.hidden = !changed;
    const full = items.length >= CERT_IMAGES.max ? FULL : '';
    state.textContent = changed ? NOT_SAVED : full;
  };

  const clearPending = (): void => {
    pending = null;
    input.value = '';
    block.hidden = true;
    preview.removeAttribute('src');
  };

  const move = (from: number, to: number): void => {
    const [moved] = items.splice(from, 1);
    if (moved) {
      items.splice(to, 0, moved);
      render();
      host.children[to]?.querySelector<HTMLButtonElement>(`[data-move="${to < from ? 'up' : 'down'}"]`)?.focus();
    }
  };

  const row = (item: Item, index: number): HTMLElement => {
    const thumb = make('img', 'cert-row__thumb');
    thumb.src = `${API.certImage}${item.id}`;
    thumb.alt = item.caption;
    thumb.width = 80;
    const caption = field({
      label: `Caption for image ${index + 1}`,
      max: CERT_IMAGES.captionMax,
      value: item.caption,
      path: `certImages.items.${index}.caption`,
      onInput: (value) => {
        item.caption = value;
        thumb.alt = value;
        refreshDirty();
      },
    });
    const up = button('Move up', () => move(index, index - 1));
    up.dataset.move = 'up';
    up.disabled = index === 0;
    const down = button('Move down', () => move(index, index + 1));
    down.dataset.move = 'down';
    down.disabled = index === items.length - 1;
    const remove = button('Remove this image', () => {
      const question =
        'Remove this certificate image? It is removed from the website when you press "Save image changes".';
      if (window.confirm(question)) {
        items.splice(index, 1);
        removed.push(item.id);
        render();
      }
    });
    const actions = make('div', 'actions');
    actions.append(up, down, remove);
    const main = make('div', 'cert-row__main');
    main.append(caption.root, actions);
    const card = make('div', 'cert-row');
    card.append(thumb, main);
    return card;
  };

  function render(): void {
    host.replaceChildren(...items.map(row));
    const full = items.length >= CERT_IMAGES.max;
    input.hidden = full;
    inputLabel.hidden = full;
    if (full) {
      clearPending();
    }
    refreshDirty();
  }

  /** Always trusts the list the server sent back; reading it again could return an older one. */
  const adopt = (next: Item[]): void => {
    items = next;
    // An image the server still lists is not removed, whatever was clicked while it was saving.
    removed = removed.filter((id) => !next.some((item) => item.id === id));
    savedJson = JSON.stringify(captioned(items));
    render();
  };

  const readItems = async (response: Response): Promise<Item[]> =>
    ((await response.json()) as { items: Item[] }).items;

  const load = async (): Promise<void> => {
    // Nothing can be added until the list is known: saving a partial list would delete the rest.
    input.disabled = true;
    clearPending();
    captionInput.value = '';
    try {
      const response = await request(API.adminCertImages);
      if (!response.ok) {
        await fail(response);
        state.textContent = NOT_LOADED;
        return;
      }
      const loaded = await readItems(response);
      // Unsaved removals are dropped with the other unsaved changes; saved ones stay removed.
      removed = [...savedRemovals];
      adopt(loaded.filter((item) => !savedRemovals.includes(item.id)));
      input.disabled = false;
    } catch {
      state.textContent = NOT_LOADED;
    }
  };

  /** One write at a time, so one request cannot undo the other. */
  const write = (control: HTMLButtonElement, task: () => Promise<void>): void => {
    if (busy) {
      return;
    }
    busy = true;
    void run(control, task).finally(() => {
      busy = false;
    });
  };

  const reportFailure = async (response: Response): Promise<void> => {
    const problem = await fail(response);
    state.textContent = problem ? `Not saved. ${problem.message}` : 'Not saved yet. Log in, then try again.';
  };

  input.addEventListener('change', () => {
    const file = input.files?.[0];
    if (!file) {
      return;
    }
    pending = null;
    block.hidden = true;
    if (file.size > CERT_IMAGES.sourceMaxBytes) {
      say('That file is over 25 MB. Choose a smaller picture.');
      return;
    }
    say('Getting the image ready…');
    prepare(file)
      .then((ready) => {
        pending = ready;
        preview.src = ready.preview;
        block.hidden = false;
        say('Type a caption, then press "Add this image".');
      })
      .catch(() => {
        clearPending();
        say(UNREADABLE);
      });
  });

  upload.addEventListener('click', () => {
    const ready = pending;
    if (!ready) {
      return;
    }
    const caption = captionInput.value.trim();
    if (!caption) {
      captionInput.focus();
      say('Type a caption for the image first.');
      return;
    }
    write(upload, async () => {
      const hadChanges = dirty();
      const form = new FormData();
      form.set('image', ready.blob, 'certificate.jpg');
      form.set('caption', caption);
      form.set('width', String(ready.width));
      form.set('height', String(ready.height));
      form.set('items', JSON.stringify(captioned(items)));
      const sent = [...removed];
      form.set('removed', JSON.stringify(sent));
      const response = await request(API.adminCertImages, { method: 'POST', body: form });
      if (!response.ok) {
        await reportFailure(response);
        return;
      }
      const next = await readItems(response);
      savedRemovals = sent;
      clearPending();
      captionInput.value = '';
      adopt(next);
      say(hadChanges ? `Image saved, along with your other image changes. ${DELAY}` : `Image saved. ${DELAY}`);
    });
  });

  save.addEventListener('click', () => {
    write(save, async () => {
      const sent = [...removed];
      const response = await request(API.adminCertImages, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: captioned(items), removed: sent }),
      });
      if (!response.ok) {
        await reportFailure(response);
        return;
      }
      const next = await readItems(response);
      savedRemovals = sent;
      adopt(next);
      say(`Image changes saved. ${DELAY}`);
    });
  });

  return { load, hasPending: () => pending !== null || dirty() };
}
