/** Opens a certificate image in a dialog. Without scripting the same link opens the image itself. */
import { SELECTORS } from './constants';

interface View {
  dialog: HTMLDialogElement;
  image: HTMLImageElement;
  caption: HTMLParagraphElement;
}

const CAPTION_ID = 'cert-lightbox-caption';

function createView(): View {
  const dialog = document.createElement('dialog');
  dialog.className = 'cert-lightbox';
  dialog.setAttribute('aria-labelledby', CAPTION_ID);
  const image = document.createElement('img');
  image.className = 'cert-lightbox__image';
  image.alt = '';
  const caption = document.createElement('p');
  caption.className = 'cert-lightbox__caption';
  caption.id = CAPTION_ID;
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'button cert-lightbox__close';
  close.textContent = 'Close';
  close.addEventListener('click', () => dialog.close());
  const body = document.createElement('div');
  body.className = 'cert-lightbox__body';
  body.append(image, caption, close);
  dialog.append(body);
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) {
      dialog.close();
    }
  });
  dialog.addEventListener('close', () => image.removeAttribute('src'));
  document.body.append(dialog);
  return { dialog, image, caption };
}

const isPlainClick = (event: MouseEvent): boolean =>
  event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;

export function initCertLightbox(): void {
  let view: View | null = null;
  document.addEventListener('click', (event) => {
    if (event.defaultPrevented || !isPlainClick(event) || !(event.target instanceof Element)) {
      return;
    }
    const link = event.target.closest<HTMLAnchorElement>(SELECTORS.certImage);
    if (!link || typeof HTMLDialogElement !== 'function') {
      return;
    }
    event.preventDefault();
    view ??= createView();
    const text = link.parentElement?.querySelector('.cert__caption')?.textContent ?? '';
    view.image.src = link.href;
    view.image.alt = text;
    view.caption.textContent = text;
    view.dialog.showModal();
  });
}
