/** Renders the owner's saved edits into the static home page. Any problem leaves the page as built. */
import { loadCertImages } from '../server/certImages';
import { loadContent } from '../server/content';
import { PAGE_HEADERS, STATUS } from '../server/constants';
import { readPhotoState } from '../server/photo';
import { buildEdits, linkPreviewEdits, type Edit } from '../server/render';
import { loadSettings } from '../server/settings';
import type { Env } from '../server/types';

const CONDITIONAL_HEADERS = ['If-None-Match', 'If-Modified-Since', 'Range'];

function apply(page: Response, edits: Edit[]): Response {
  const rewriter = new HTMLRewriter();
  for (const edit of edits) {
    rewriter.on(edit.selector, {
      element(element) {
        if (edit.kind === 'text') {
          element.setInnerContent(edit.value);
        } else if (edit.kind === 'attribute') {
          element.setAttribute(edit.name, edit.value);
        } else if (edit.kind === 'removeAttribute') {
          element.removeAttribute(edit.name);
        } else if (edit.kind === 'inner') {
          element.setInnerContent(edit.markup, { html: true });
        } else if (edit.kind === 'append') {
          element.append(edit.markup, { html: true });
        } else if (edit.kind === 'before') {
          element.before(edit.markup, { html: true });
        } else {
          element.remove();
        }
      },
    });
  }
  return rewriter.transform(page);
}

/** Without storage only the link preview is filled in; if storage fails, nothing is changed. */
async function loadEdits(kv: KVNamespace | undefined, origin: string): Promise<Edit[] | null> {
  const preview = linkPreviewEdits(origin);
  if (!kv) {
    return preview;
  }
  try {
    const [content, settings, photo, certImages] = await Promise.all([
      loadContent(kv),
      loadSettings(kv),
      readPhotoState(kv),
      // An unreadable image list must not hide the owner's other edits.
      loadCertImages(kv).catch(() => []),
    ]);
    return content ? [...preview, ...buildEdits(content, settings, photo, certImages)] : null;
  } catch {
    return null;
  }
}

export const onRequest: PagesFunction<Env> = async ({ request, env, next }) => {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return next();
  }
  // Ask for the whole page: a "not modified" reply would keep an old copy in the browser.
  const headers = new Headers(request.headers);
  CONDITIONAL_HEADERS.forEach((name) => headers.delete(name));
  const page = await next(request.url, { method: request.method, headers });
  if (page.status !== STATUS.ok) {
    return page;
  }
  const edits = await loadEdits(env.PORTFOLIO_KV, new URL(request.url).origin);
  const source = edits ? apply(page, edits) : page;
  const response = new Response(source.body, source);
  response.headers.delete('ETag');
  response.headers.delete('Content-Length');
  for (const [name, value] of Object.entries(PAGE_HEADERS)) {
    response.headers.set(name, value);
  }
  return response;
};
