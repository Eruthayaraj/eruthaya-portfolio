/** One box per editable text, each showing what is currently on the website. */
import { SLOT_NAMES, TEXT_SLOTS, type ContentDefaults } from '../shared/content';
import type { Draft } from './draft';
import { button, field } from './dom';

const LONG_TEXT = 60;

export function renderTextFields(host: Element, draft: Draft, defaults: ContentDefaults, onChange: () => void): void {
  const nodes = SLOT_NAMES.map((name) => {
    const { label, max, multiline } = TEXT_SLOTS[name];
    const box = field({
      label,
      max,
      value: draft.texts[name],
      path: `texts.${name}`,
      rows: multiline ? 6 : max > LONG_TEXT ? 2 : undefined,
      onInput: (value) => {
        draft.texts[name] = value;
        onChange();
      },
    });
    box.root.append(button('Use original', () => box.set(defaults.texts[name]), 'linkish'));
    return box.root;
  });
  host.replaceChildren(...nodes);
}
