import { describe, expect, it } from 'vitest';
import { billingPeriodsFor, paidMonths, waiverMonths } from './period';

const prepay = { discountRules: [{ type: 'PREPAY_FREE_MONTHS', min_months: 12, free_months: 2 }] };
const lite = { ...prepay, metadata: { setup_fee_waiver_min_months: 3 } };

describe('billing period pricing', () => {
  it('bills 10 of 12 months on plans with the prepay rule only', () => {
    expect(paidMonths(prepay, 12)).toBe(10);
    expect(paidMonths(prepay, 6)).toBe(6);
    expect(paidMonths({}, 12)).toBe(12);
    expect(paidMonths(null, 1)).toBe(1);
  });

  it('reads the waiver threshold with a default of 6', () => {
    expect(waiverMonths(lite)).toBe(3);
    expect(waiverMonths(prepay)).toBe(6);
    expect(waiverMonths(undefined)).toBe(6);
  });

  it('offers 3 months only where it waives onboarding', () => {
    expect(billingPeriodsFor(lite).map((p) => p.months)).toEqual([1, 3, 6, 12]);
    expect(billingPeriodsFor(prepay).map((p) => p.months)).toEqual([1, 6, 12]);
  });
});
