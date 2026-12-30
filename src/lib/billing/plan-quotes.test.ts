import { describe, expect, it, vi } from 'vitest';

// format.ts takes formatCurrency from the shared UI library; a plain stand-in keeps this a node test.
vi.mock('@bengo-hub/shared-ui-lib', () => ({
  formatCurrency: (n: number, c: string) => `${c} ${n.toLocaleString('en-KE')}`,
}));

import type { PlanQuote, PlanQuotes } from '@/lib/api/plan-quotes';
import type { CatalogMaps } from '@/lib/plans/catalog';
import { fmtDate } from './format';
import { includedNote, isOpenQuote, newItemLabels, quoteFor, quoteNote, quoteRows } from './plan-quotes';

const RENEWAL = '2027-01-29T00:00:00Z';

function quote(over: Partial<PlanQuote> = {}): PlanQuote {
  return { plan_code: 'ERP_GROWTH', action: 'upgrade', monthly_after: 24800, due_now: 0, due_at_renewal: 0, included_items: 0, total_items: 0, ...over };
}

const quotes: PlanQuotes = {
  currency: 'KES', status: 'ACTIVE', plan_code: 'POWERSUITE_HOSP_PRO', monthly_now: 8000, renewal_date: RENEWAL, renewal_invoice_out: false,
  quotes: [quote(), quote({ plan_code: 'POWERSUITE_HOSP_PRO', action: 'current', message: 'You are already on Pro.' })],
};

const names = { planName: 'ERP Growth', currentName: 'PowerSuite Pro', currentCode: 'POWERSUITE_HOSP_PRO', currency: 'KES' };
const lines = [
  { plan_code: 'ERP_GROWTH', plan_name: 'ERP Growth', full_price: 20000, price: 20000, is_main: true },
  { plan_code: 'POWERSUITE_HOSP_PRO', plan_name: 'PowerSuite Pro', full_price: 8000, price: 4800, is_main: false },
];

describe('quoteFor and isOpenQuote', () => {
  it('finds a plan by code and tells a change from an answer', () => {
    expect(quoteFor(quotes, 'ERP_GROWTH')?.action).toBe('upgrade');
    expect(quoteFor(quotes, 'NOPE')).toBeUndefined();
    expect(quoteFor(null, 'ERP_GROWTH')).toBeUndefined();
    expect(isOpenQuote(quoteFor(quotes, 'ERP_GROWTH'))).toBe(true);
    expect(isOpenQuote(quoteFor(quotes, 'POWERSUITE_HOSP_PRO'))).toBe(false);
    expect(isOpenQuote(undefined)).toBe(false);
  });
});

describe('quoteNote', () => {
  it('says what happens to the plan the business has', () => {
    expect(quoteNote(quote({ reason: 'superset' }), names)).toBe('ERP Growth includes everything in PowerSuite Pro, so it replaces it today.');
    expect(quoteNote(quote({ reason: 'same_service' }), names)).toBe('ERP Growth replaces PowerSuite Pro today.');
    expect(quoteNote(quote({ reason: 'anchor', lines }), names)).toBe(
      'ERP Growth becomes your main plan today. PowerSuite Pro stays on for the tools ERP Growth does not have, at KES 4,800 a month instead of KES 8,000.',
    );
    expect(quoteNote(quote({ reason: 'anchor', lines: [lines[0]] }), names)).toContain('covers what you use in PowerSuite Pro');
  });

  it('gives the date when the change waits for the renewal', () => {
    expect(quoteNote(quote({ action: 'downgrade', starts_at: RENEWAL }), names)).toBe(`ERP Growth starts on ${fmtDate(RENEWAL)}. You keep PowerSuite Pro until then.`);
    expect(quoteNote(quote({ action: 'add_on', starts_at: RENEWAL }), names)).toContain('You keep what you have now until then.');
  });

  it('does not promise a date for a cheaper plan on a trial', () => {
    expect(quoteNote(quote({ action: 'downgrade', reason: 'same_service' }), names)).toBe('ERP Growth replaces PowerSuite Pro today.');
  });

  it('explains an add-on, with or without overlap', () => {
    const line = { plan_code: 'ERP_GROWTH', plan_name: 'ERP Growth', full_price: 2000, price: 1200, is_main: false };
    expect(quoteNote(quote({ action: 'add_on', lines: [line] }), names)).toContain('You pay only for what you do not have yet.');
    expect(quoteNote(quote({ action: 'add_on', lines: [{ ...line, price: 2000 }] }), names)).toBe('It goes on top of PowerSuite Pro and renews with it.');
    expect(quoteNote(quote({ action: 'add_on', reason: 'resume' }), names)).toContain('was due to end at your renewal');
  });

  it("repeats the API's own words when nothing can be taken", () => {
    expect(quoteNote(quote({ action: 'covered', message: 'Everything in ERP Growth is already covered by your plan.' }), names)).toBe(
      'Everything in ERP Growth is already covered by your plan.',
    );
  });
});

describe('quoteRows', () => {
  it('lists each plan, the monthly bill and the amount for the days left', () => {
    expect(quoteRows(quote({ lines, due_now: 11200 }), quotes)).toEqual([
      { label: 'ERP Growth', value: 'KES 20,000' },
      { label: 'PowerSuite Pro (list price KES 8,000)', value: 'KES 4,800' },
      { label: 'Your bill a month', value: 'KES 24,800', strong: true },
      { label: `To pay now, for the days to ${fmtDate(RENEWAL)}`, value: 'KES 11,200', strong: true },
    ]);
  });

  it('leaves the plan lines out when there is only one plan', () => {
    expect(quoteRows(quote({ lines: [lines[0]] }), quotes).map((r) => r.label)).toEqual(['Your bill a month', 'To pay now']);
  });

  it('has nothing to pay during a trial', () => {
    expect(quoteRows(quote({ due_now: 0 }), { ...quotes, status: 'TRIAL' }).at(-1)?.value).toBe(`Nothing until your trial ends on ${fmtDate(RENEWAL)}`);
  });

  it('shows the extra bill for the next period when its invoice is already out', () => {
    const rows = quoteRows(quote({ due_now: 18000, due_at_renewal: 27000 }), { ...quotes, renewal_invoice_out: true });
    expect(rows.slice(1)).toEqual([
      { label: 'To pay now', value: 'KES 18,000', strong: true },
      { label: `Added to your bill of ${fmtDate(RENEWAL)}`, value: 'KES 27,000' },
    ]);
  });

  it('can leave out what is due', () => {
    expect(quoteRows(quote({ due_now: 11200 }), quotes, { due: false }).map((r) => r.label)).toEqual(['Your bill a month']);
  });
});

describe('includedNote', () => {
  it('counts what the business already has', () => {
    expect(includedNote(quote({ included_items: 12, total_items: 40 }))).toBe('12 of its 40 features and limits are already in your plan.');
    expect(includedNote(quote({ included_items: 40, total_items: 40 }))).toBe('Everything in it is already in your plan.');
    expect(includedNote(quote({ included_items: 0, total_items: 40 }))).toBe('');
  });
});

describe('newItemLabels', () => {
  const maps: CatalogMaps = {
    featureInfo: {
      payroll: { label: 'Payroll', category: 'HR', serviceTag: 'erp' },
      erp_access: { label: 'ERP access', category: 'Cross-Service Access', serviceTag: 'erp' },
    },
    limitInfo: {
      max_users: { label: 'Users', isOverage: false, serviceTag: 'erp' },
      sms_overage: { label: 'SMS price', isOverage: true, serviceTag: 'erp' },
    },
    internal: new Set(['erp_access']),
    comparisonFeatures: [],
  };

  it('names new features first, then raised limits with what the business has now', () => {
    const q = quote({
      new_features: ['payroll', 'erp_access', 'not_in_catalog'],
      new_limits: [
        { key: 'max_users', from: 10, to: -1 },
        { key: 'max_employees', from: null, to: 100 },
        { key: 'sms_overage', from: 1, to: 2 },
      ],
    });
    expect(newItemLabels(q, maps)).toEqual(['Payroll', 'Unlimited Users (now 10)', '100 max employees']);
  });
});
