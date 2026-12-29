/** Wires the SIP sliders and typed fields to the pure calculation. */
import { CURRENCY_LOCALE, SELECTORS, SIP_BOUNDS, type Bounds } from './constants';
import { calculateSip, clampToBounds, type SipInput } from './sip';

type FieldName = keyof typeof SIP_BOUNDS;

const rupees = new Intl.NumberFormat(CURRENCY_LOCALE, {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

const VALUE_TEXT: Record<FieldName, (value: number) => string> = {
  monthly: (value) => `${rupees.format(value)} per month`,
  years: (value) => `${value} ${value === 1 ? 'year' : 'years'}`,
  rate: (value) => `${value} percent per year, assumed`,
};

function bindField(root: Element, name: FieldName, onChange: (value: number) => void): void {
  const bounds: Bounds = SIP_BOUNDS[name];
  const range = root.querySelector<HTMLInputElement>(`[data-field="${name}"] input[type="range"]`);
  const typed = root.querySelector<HTMLInputElement>(`[data-field="${name}"] input[type="number"]`);
  if (!range || !typed) {
    return;
  }

  for (const input of [range, typed]) {
    input.min = String(bounds.min);
    input.max = String(bounds.max);
    input.step = String(bounds.step);
    input.value = String(bounds.initial);
  }
  range.setAttribute('aria-valuetext', VALUE_TEXT[name](bounds.initial));

  const apply = (value: number): void => {
    range.setAttribute('aria-valuetext', VALUE_TEXT[name](value));
    onChange(value);
  };

  range.addEventListener('input', () => {
    typed.value = range.value;
    apply(Number(range.value));
  });

  // While typing, follow only complete in-range values so partial input is not rewritten.
  typed.addEventListener('input', () => {
    const value = Number(typed.value);
    if (typed.value !== '' && value >= bounds.min && value <= bounds.max) {
      range.value = String(value);
      apply(clampToBounds(value, bounds));
    }
  });

  typed.addEventListener('change', () => {
    const value = clampToBounds(typed.value === '' ? Number.NaN : Number(typed.value), bounds);
    typed.value = String(value);
    range.value = String(value);
    apply(value);
  });
}

export function initSipWidget(): void {
  const root = document.querySelector(SELECTORS.sip);
  if (!root) {
    return;
  }
  const output = (key: string): Element | null => root.querySelector(`[data-output="${key}"]`);
  const value = output('value');
  const invested = output('invested');
  const gain = output('gain');

  let input: SipInput = {
    monthly: SIP_BOUNDS.monthly.initial,
    years: SIP_BOUNDS.years.initial,
    rate: SIP_BOUNDS.rate.initial,
  };

  const render = (): void => {
    const result = calculateSip(input);
    if (value && invested && gain) {
      value.textContent = rupees.format(result.futureValue);
      invested.textContent = rupees.format(result.invested);
      gain.textContent = rupees.format(result.gain);
    }
  };

  for (const name of Object.keys(SIP_BOUNDS) as FieldName[]) {
    bindField(root, name, (next) => {
      input = { ...input, [name]: next };
      render();
    });
  }
  render();
}
