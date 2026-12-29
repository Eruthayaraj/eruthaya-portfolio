/** Editor for the sections the owner adds: add, edit, reorder, hide and delete. */
import { LIMITS, type CertificateItem, type FaqItem, type Section, type SectionType } from '../shared/content';
import { newSectionId, type Draft } from './draft';
import { button, field, make } from './dom';
import { say } from './session';

const KIND_NAMES: Readonly<Record<SectionType, string>> = {
  text: 'Text',
  certificates: 'Certificates',
  faq: 'Questions and answers',
};

const emptyCertificate = (): CertificateItem => ({ title: '', date: '', description: '' });
const emptyQuestion = (): FaqItem => ({ question: '', answer: '' });

function createSection(type: SectionType): Section {
  const base = { id: newSectionId(), title: '', visible: true };
  if (type === 'text') {
    return { ...base, type, body: '' };
  }
  return type === 'certificates'
    ? { ...base, type, items: [emptyCertificate()] }
    : { ...base, type, items: [emptyQuestion()] };
}

interface Context {
  path: string;
  onChange: () => void;
  /** Redraws the list after items or sections are added, moved or removed. */
  redraw: () => void;
}

interface Spec<T> {
  noun: string;
  max: number;
  create: () => T;
  fields: readonly { key: keyof T & string; label: string; max: number; rows?: number }[];
}

const CERTIFICATES: Spec<CertificateItem> = {
  noun: 'certificate',
  max: LIMITS.certificateItems,
  create: emptyCertificate,
  fields: [
    { key: 'title', label: 'Certificate name', max: LIMITS.certificateTitle },
    { key: 'date', label: 'Date (optional)', max: LIMITS.certificateDate },
    { key: 'description', label: 'Short description (optional)', max: LIMITS.certificateDescription, rows: 3 },
  ],
};

const QUESTIONS: Spec<FaqItem> = {
  noun: 'question',
  max: LIMITS.faqItems,
  create: emptyQuestion,
  fields: [
    { key: 'question', label: 'Question', max: LIMITS.faqQuestion },
    { key: 'answer', label: 'Answer', max: LIMITS.faqAnswer, rows: 4 },
  ],
};

function itemList<T extends CertificateItem | FaqItem>(items: T[], spec: Spec<T>, context: Context): HTMLElement[] {
  const blocks = items.map((item, index) => {
    const values = item as unknown as Record<string, string>;
    const block = make('fieldset', 'item');
    block.append(make('legend', '', `${spec.noun} ${index + 1}`));
    for (const { key, label, max, rows } of spec.fields) {
      block.append(
        field({
          label,
          max,
          rows,
          value: values[key] ?? '',
          path: `${context.path}.items.${index}.${key}`,
          onInput: (value) => {
            values[key] = value;
            context.onChange();
          },
        }).root,
      );
    }
    if (items.length > 1) {
      block.append(
        button(`Remove this ${spec.noun}`, () => {
          if (window.confirm(`Remove this ${spec.noun}?`)) {
            items.splice(index, 1);
            context.redraw();
          }
        }),
      );
    }
    return block;
  });
  if (items.length >= spec.max) {
    return blocks;
  }
  const more = button(`Add another ${spec.noun}`, () => {
    items.push(spec.create());
    context.redraw();
  });
  return [...blocks, more];
}

function contents(section: Section, context: Context): HTMLElement[] {
  if (section.type === 'certificates') {
    return itemList(section.items, CERTIFICATES, context);
  }
  if (section.type === 'faq') {
    return itemList(section.items, QUESTIONS, context);
  }
  const body = field({
    label: 'Text (leave an empty line between paragraphs)',
    max: LIMITS.textBody,
    rows: 8,
    value: section.body,
    path: `${context.path}.body`,
    onInput: (value) => {
      section.body = value;
      context.onChange();
    },
  });
  return [body.root];
}

export function initSections(host: Element, draft: () => Draft, onChange: () => void): { render: () => void } {
  const render = (): void => {
    const { sections } = draft();
    const changed = (): void => {
      render();
      onChange();
    };
    const move = (from: number, to: number): void => {
      const [moved] = sections.splice(from, 1);
      if (moved) {
        sections.splice(to, 0, moved);
        changed();
        host.children[to]?.querySelector<HTMLButtonElement>(`[data-move="${to < from ? 'up' : 'down'}"]`)?.focus();
      }
    };

    host.replaceChildren(
      ...sections.map((section, index) => {
        const context: Context = { path: `sections.${index}`, onChange, redraw: changed };
        const card = make('div', section.visible ? 'section-card' : 'section-card is-hidden');
        const state = section.visible ? '' : ' (hidden from the website)';
        card.append(make('h3', '', `${KIND_NAMES[section.type]}${state}`));
        card.append(
          field({
            label: 'Heading',
            max: LIMITS.sectionTitle,
            value: section.title,
            path: `${context.path}.title`,
            onInput: (value) => {
              section.title = value;
              onChange();
            },
          }).root,
          ...contents(section, context),
        );

        const up = button('Move up', () => move(index, index - 1));
        up.dataset.move = 'up';
        up.disabled = index === 0;
        const down = button('Move down', () => move(index, index + 1));
        down.dataset.move = 'down';
        down.disabled = index === sections.length - 1;
        const actions = make('div', 'actions section-card__actions');
        actions.append(
          up,
          down,
          button(section.visible ? 'Hide' : 'Show', () => {
            section.visible = !section.visible;
            changed();
          }),
          button('Delete section', () => {
            if (window.confirm(`Delete the section "${section.title || KIND_NAMES[section.type]}"?`)) {
              sections.splice(index, 1);
              changed();
            }
          }),
        );
        card.append(actions);
        return card;
      }),
    );
  };

  document.querySelectorAll<HTMLButtonElement>('[data-add]').forEach((control) => {
    control.addEventListener('click', () => {
      const { sections } = draft();
      if (sections.length >= LIMITS.sections) {
        say(`You can have at most ${LIMITS.sections} extra sections.`);
        return;
      }
      sections.push(createSection(control.dataset.add as SectionType));
      render();
      onChange();
      host.lastElementChild?.querySelector('input')?.focus();
    });
  });

  return { render };
}
