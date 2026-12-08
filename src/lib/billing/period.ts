// Billing-period pricing rules, mirroring subscriptions-api's billing_cycle.go (PaidMonths,
// WaiverMonths). The plan row carries them, so the platform owner can change them per plan:
//   - metadata.setup_fee_waiver_min_months: the upfront period that waives the onboarding fee
//     (default 6; PowerSuite Lite uses 3).
//   - discountRules [{type: 'PREPAY_FREE_MONTHS', min_months: 12, free_months: 2}]: a 12-month
//     period bills 10 months ("pay 12 months upfront, get 2 free").

export const DEFAULT_WAIVER_MONTHS = 6;

/** The fields of a plan discount rule this module reads (types/plan.ts DiscountRule fits it). */
export interface DiscountRule {
  type?: string;
  min_months?: number;
  free_months?: number;
}

export interface PeriodPricingPlan {
  metadata?: Record<string, unknown> | null;
  discountRules?: DiscountRule[] | null;
}

function toInt(v: unknown): number {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v) : NaN;
  return Number.isFinite(n) ? Math.trunc(n) : 0;
}

/** The months of upfront payment that waive the plan's onboarding fee. */
export function waiverMonths(plan?: PeriodPricingPlan | null): number {
  const n = toInt(plan?.metadata?.setup_fee_waiver_min_months);
  return n > 0 ? n : DEFAULT_WAIVER_MONTHS;
}

/** How many months of the base price a period of `months` bills (never below 1). */
export function paidMonths(plan: PeriodPricingPlan | null | undefined, months: number): number {
  if (months <= 0) return 1;
  let free = 0;
  for (const r of plan?.discountRules ?? []) {
    if (r?.type !== 'PREPAY_FREE_MONTHS') continue;
    const min = toInt(r.min_months);
    const f = toInt(r.free_months);
    if (min > 0 && months >= min && f > free) free = f;
  }
  return Math.max(1, months - free);
}

export interface BillingPeriod {
  cycle: 'MONTHLY' | 'QUARTERLY' | 'SEMI_ANNUAL' | 'ANNUAL';
  months: number;
  label: string;
}

const PERIODS: BillingPeriod[] = [
  { cycle: 'MONTHLY', months: 1, label: 'Monthly' },
  { cycle: 'QUARTERLY', months: 3, label: '3 Months' },
  { cycle: 'SEMI_ANNUAL', months: 6, label: '6 Months' },
  { cycle: 'ANNUAL', months: 12, label: '12 Months' },
];

/**
 * The periods a plan offers at checkout: monthly, 6 and 12 months, plus 3 months when the plan
 * waives its onboarding fee on 3 months (PowerSuite Lite), so that waiver can be reached.
 */
export function billingPeriodsFor(plan?: PeriodPricingPlan | null): BillingPeriod[] {
  const w = waiverMonths(plan);
  return PERIODS.filter((p) => p.cycle !== 'QUARTERLY' || w <= 3);
}
