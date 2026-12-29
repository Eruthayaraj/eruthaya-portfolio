/** Pure SIP illustration maths. No DOM access. */
import { MONTHS_PER_YEAR, PERCENT, SIP_BOUNDS, type Bounds } from './constants';

export interface SipInput {
  readonly monthly: number;
  readonly years: number;
  readonly rate: number;
}

export interface SipResult {
  readonly invested: number;
  readonly futureValue: number;
  readonly gain: number;
}

/** Forces a value into range and onto the slider's step grid. */
export function clampToBounds(value: number, bounds: Bounds): number {
  if (!Number.isFinite(value)) {
    return bounds.initial;
  }
  const limited = Math.min(bounds.max, Math.max(bounds.min, value));
  const snapped = Math.round(limited / bounds.step) * bounds.step;
  return Math.min(bounds.max, Math.max(bounds.min, snapped));
}

/** Future value of a monthly instalment paid at the start of each month. */
export function calculateSip(input: SipInput): SipResult {
  const monthly = clampToBounds(input.monthly, SIP_BOUNDS.monthly);
  const years = clampToBounds(input.years, SIP_BOUNDS.years);
  const rate = clampToBounds(input.rate, SIP_BOUNDS.rate);

  const monthlyRate = rate / (MONTHS_PER_YEAR * PERCENT);
  const months = years * MONTHS_PER_YEAR;
  const growth = (Math.pow(1 + monthlyRate, months) - 1) / monthlyRate;

  const invested = Math.round(monthly * months);
  const futureValue = Math.round(monthly * growth * (1 + monthlyRate));
  return { invested, futureValue, gain: futureValue - invested };
}
