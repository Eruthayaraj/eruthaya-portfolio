import { describe, expect, it } from 'vitest';
import { SIP_BOUNDS } from '../src/constants';
import { calculateSip, clampToBounds } from '../src/sip';

/** Independent reference: add each instalment, then apply that month's growth. */
function simulate(monthly: number, years: number, rate: number): number {
  let balance = 0;
  for (let month = 0; month < years * 12; month += 1) {
    balance = (balance + monthly) * (1 + rate / 1200);
  }
  return balance;
}

const base = { monthly: 5000, years: 10, rate: 10 };

describe('calculateSip', () => {
  it('matches a month-by-month simulation within one rupee', () => {
    const result = calculateSip(base);
    expect(Math.abs(result.futureValue - simulate(5000, 10, 10))).toBeLessThanOrEqual(1);
    expect(Math.abs(result.futureValue - 1_032_760)).toBeLessThanOrEqual(1);
  });

  it('reports the invested amount and the gain', () => {
    const result = calculateSip(base);
    expect(result.invested).toBe(600_000);
    expect(result.gain).toBe(result.futureValue - result.invested);
  });

  it.each([
    ['monthly', { ...base, monthly: 5500 }],
    ['years', { ...base, years: 11 }],
    ['rate', { ...base, rate: 10.5 }],
  ])('increases with %s', (_name, input) => {
    expect(calculateSip(input).futureValue).toBeGreaterThan(calculateSip(base).futureValue);
  });

  it('clamps out-of-range input to the slider bounds', () => {
    expect(calculateSip({ monthly: 1, years: 99, rate: -5 })).toEqual(
      calculateSip({ monthly: 500, years: 30, rate: 1 }),
    );
  });

  it('returns whole rupees', () => {
    const result = calculateSip({ monthly: 1500, years: 7, rate: 8.5 });
    for (const value of Object.values(result)) {
      expect(Number.isInteger(value)).toBe(true);
    }
  });
});

describe('clampToBounds', () => {
  it('falls back to the initial value for non-numbers', () => {
    expect(clampToBounds(Number.NaN, SIP_BOUNDS.monthly)).toBe(5000);
  });

  it('snaps to the step grid', () => {
    expect(clampToBounds(5240, SIP_BOUNDS.monthly)).toBe(5000);
    expect(clampToBounds(10.3, SIP_BOUNDS.rate)).toBe(10.5);
  });
});
