/** Response helpers. `_headers` does not cover Function responses, so headers are set here. */
import { STATUS } from './constants';

const BASE_HEADERS: Readonly<Record<string, string>> = {
  'Cache-Control': 'no-store',
  'X-Robots-Tag': 'noindex',
  'X-Content-Type-Options': 'nosniff',
};

export function json(data: unknown, status: number = STATUS.ok): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...BASE_HEADERS, 'Content-Type': 'application/json; charset=utf-8' },
  });
}

export function error(message: string, status: number, field?: string): Response {
  return json(field ? { error: message, field } : { error: message }, status);
}

export function empty(headers: Record<string, string> = {}): Response {
  return new Response(null, { status: STATUS.noContent, headers: { ...BASE_HEADERS, ...headers } });
}

export function withBaseHeaders(response: Response): Response {
  const copy = new Response(response.body, response);
  for (const [name, value] of Object.entries(BASE_HEADERS)) {
    copy.headers.set(name, value);
  }
  return copy;
}

export function isSameOrigin(request: Request): boolean {
  return request.headers.get('Origin') === new URL(request.url).origin;
}

/** Reads at most `limit` bytes of the body; returns null when the body is larger. */
export async function readLimited(request: Request, limit: number): Promise<Uint8Array | null> {
  if (!request.body) {
    return new Uint8Array(0);
  }
  const reader = (request.body as ReadableStream<Uint8Array>).getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  let chunk = await reader.read();
  while (!chunk.done && total <= limit) {
    chunks.push(chunk.value);
    total += chunk.value.byteLength;
    chunk = total <= limit ? await reader.read() : chunk;
  }
  if (total > limit) {
    await reader.cancel();
    return null;
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const part of chunks) {
    bytes.set(part, offset);
    offset += part.byteLength;
  }
  return bytes;
}

/** Parses a small JSON body; returns undefined when it is missing, oversized or malformed. */
export async function readJson(request: Request, limit: number): Promise<unknown> {
  const bytes = await readLimited(request, limit);
  if (!bytes) {
    return undefined;
  }
  try {
    return JSON.parse(new TextDecoder().decode(bytes)) as unknown;
  } catch {
    return undefined;
  }
}
