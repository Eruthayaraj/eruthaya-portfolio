/** Photo card: resize in the browser, preview, upload and remove. */
import { API } from '../src/constants';
import { squareCrop } from './crop';
import { element } from './dom';
import { request, run, say, fail, readVersion } from './session';

const SOURCE_MAX_BYTES = 25 * 1024 * 1024;
const JPEG_QUALITY = 0.86;

const UNREADABLE =
  'This picture could not be opened here. Try a JPEG, or take a screenshot of the photo and choose that.';

export const photoUrl = (version: string): string =>
  version ? `${API.photo}?v=${encodeURIComponent(version)}` : API.photo;

interface Prepared {
  blob: Blob;
  preview: string;
}

/** Redrawing on a canvas also drops location and camera details from the file. */
async function prepare(file: File): Promise<Prepared> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const { sx, sy, side, size } = squareCrop(bitmap.width, bitmap.height);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  if (!context) {
    throw new Error('No canvas');
  }
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, size, size);
  context.drawImage(bitmap, sx, sy, side, side, 0, 0, size, size);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', JPEG_QUALITY));
  if (!blob) {
    throw new Error('No image');
  }
  // A data: URL keeps the preview inside the site's Content-Security-Policy.
  return { blob, preview: canvas.toDataURL('image/jpeg', JPEG_QUALITY) };
}

export interface PhotoCard {
  showSaved: (version: string | null) => void;
  hasPending: () => boolean;
}

export function initPhoto(): PhotoCard {
  const input = element<HTMLInputElement>('#photo');
  const image = element<HTMLImageElement>('[data-preview]');
  const monogram = element<HTMLElement>('[data-monogram]');
  const upload = element<HTMLButtonElement>('[data-upload]');
  const remove = element<HTMLButtonElement>('[data-delete]');
  let pending: Prepared | null = null;
  let saved: string | null = null;

  const show = (source: string | null): void => {
    image.hidden = source === null;
    monogram.hidden = source !== null;
    if (source === null) {
      image.removeAttribute('src');
    } else {
      image.src = source;
    }
  };

  const showSaved = (version: string | null): void => {
    saved = version;
    pending = null;
    input.value = '';
    upload.hidden = true;
    remove.hidden = version === null;
    show(version === null ? null : photoUrl(version));
  };

  input.addEventListener('change', () => {
    const file = input.files?.[0];
    if (!file) {
      return;
    }
    pending = null;
    upload.hidden = true;
    if (file.size > SOURCE_MAX_BYTES) {
      say('That file is over 25 MB. Choose a smaller photo.');
      return;
    }
    say('Getting the photo ready…');
    prepare(file)
      .then((ready) => {
        pending = ready;
        show(ready.preview);
        upload.hidden = false;
        say('Press "Use this photo" to put it on the website.');
      })
      .catch(() => {
        showSaved(saved);
        say(UNREADABLE);
      });
  });

  upload.addEventListener('click', () => {
    const ready = pending;
    if (!ready) {
      return;
    }
    void run(upload, async () => {
      const response = await request(API.adminPhoto, {
        method: 'POST',
        headers: { 'Content-Type': 'image/jpeg' },
        body: ready.blob,
      });
      if (!response.ok) {
        await fail(response);
        return;
      }
      showSaved(await readVersion(response));
      say('Photo saved. The website can take up to a minute to update.');
    });
  });

  remove.addEventListener('click', () => {
    if (!window.confirm('Remove the photo? The website will show the ER letters instead.')) {
      return;
    }
    void run(remove, async () => {
      const response = await request(API.adminPhoto, { method: 'DELETE' });
      if (!response.ok) {
        await fail(response);
        return;
      }
      showSaved(null);
      say('Photo removed.');
    });
  });

  return { showSaved, hasPending: () => pending !== null };
}
