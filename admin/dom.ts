/** Small DOM helpers. Text is only ever written with textContent or value. */

export function element<T extends Element>(selector: string): T {
  const found = document.querySelector<T>(selector);
  if (!found) {
    throw new Error(`Missing element: ${selector}`);
  }
  return found;
}

export function make<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = '',
  text = '',
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

export function button(label: string, onClick: () => void, className = 'button button--ghost'): HTMLButtonElement {
  const node = make('button', className, label);
  node.type = 'button';
  node.addEventListener('click', onClick);
  return node;
}

export interface FieldOptions {
  label: string;
  value: string;
  max: number;
  /** Where the server reports problems with this field. */
  path: string;
  rows?: number;
  onInput: (value: string) => void;
}

export interface Field {
  root: HTMLElement;
  set: (value: string) => void;
}

export function field({ label, value, max, path, rows, onInput }: FieldOptions): Field {
  const root = make('div', 'field-group');
  const id = `f-${path.replace(/\./g, '-')}`;
  const caption = make('label', '', label);
  caption.htmlFor = id;
  const input = rows ? make('textarea') : make('input');
  if (input instanceof HTMLTextAreaElement) {
    input.rows = rows ?? 3;
  }
  input.id = id;
  input.maxLength = max;
  input.value = value;
  input.dataset.path = path;
  const count = make('span', 'count');
  const refresh = (): void => {
    count.textContent = `${input.value.length} of ${max} characters`;
  };
  input.addEventListener('input', () => {
    refresh();
    onInput(input.value);
  });
  refresh();
  root.append(caption, input, count);
  return {
    root,
    set: (next) => {
      input.value = next;
      refresh();
      onInput(next);
    },
  };
}
