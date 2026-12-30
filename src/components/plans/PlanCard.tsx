'use client';

import { useId, type ReactNode } from 'react';
import { Check, ChevronRight, Star } from 'lucide-react';
import { Button } from '@/components/ui/base';
import { QuoteBill } from '@/components/plans/QuoteBill';
import { cn } from '@/lib/utils';
import { fmtMoney } from '@/lib/billing/format';
import { paidMonths, waiverMonths } from '@/lib/billing/period';
import type { QuoteRow } from '@/lib/billing/plan-quotes';
import { isCustomQuotePlan, planTierLabel, type BillingKind, type LimitInfo, type Plan } from '@/lib/plans/catalog';

export type PlanBadge = 'recommended' | 'current' | 'expired' | 'selected' | null;

export interface PlanCta {
  label: string;
  onClick?: () => void;
  disabled?: boolean;
  tone: 'primary' | 'outline' | 'danger' | 'current';
  /** A short line under the button (the add-on rule and price), read out with it. */
  note?: string;
}

/** What the plan means for a business that already has one (the API's quote, in words). */
export interface PlanOffer {
  /** The bill after the change; empty when nothing changes. */
  rows: QuoteRow[];
  /** How much of the plan the business already has. */
  included?: string;
  /** What is new for the business. Set, it replaces the plain "What you get" list. */
  newItems?: string[];
}

interface Props {
  plan: Plan;
  prevPlan?: Plan;
  group: string;
  kind: BillingKind;
  badge: PlanBadge;
  cta: PlanCta;
  limitInfo: Record<string, LimitInfo>;
  offer?: PlanOffer;
}

const MAX_ITEMS = 5;

const BADGE: Record<Exclude<PlanBadge, null>, { text: string; className: string }> = {
  recommended: { text: 'Recommended', className: 'bg-primary text-primary-foreground' },
  current: { text: 'Your plan', className: 'bg-blue-600 text-white' },
  expired: { text: 'Expired', className: 'bg-red-600 text-white' },
  selected: { text: 'Your selection', className: 'border border-primary/30 bg-primary/10 text-primary' },
};

function Item({ children }: { children: ReactNode }) {
  return (
    <li className="flex items-start gap-2 text-sm text-foreground">
      <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-primary/10">
        <Check className="h-2.5 w-2.5 text-primary" aria-hidden />
      </span>
      <span>{children}</span>
    </li>
  );
}

/**
 * One plan. The price sits on one line ("KES 4,500 /mo"); the one-time setup fee is its own small
 * pill under it, so it never wraps into the price and is never hidden. A business with a plan pays
 * no second setup fee, so with an offer the pill gives way to its own bill.
 */
export function PlanCard({ plan, prevPlan, group, kind, badge, cta, limitInfo, offer }: Props) {
  const noteId = useId();
  const name = planTierLabel(plan.planCode, group);
  const setupFee = plan.setupFee ?? 0;
  const limits = Object.entries(plan.tierLimits ?? {}).filter(([k]) => !limitInfo[k]?.isOverage);
  const prev = prevPlan?.tierLimits ?? {};
  const improved = prevPlan
    ? limits.filter(([k, v]) => {
        const p = prev[k];
        if (p === undefined) return true;
        if (v === -1 && p !== -1) return true;
        return typeof v === 'number' && typeof p === 'number' && v > p;
      })
    : limits;
  const newItems = offer?.newItems ?? [];
  const shown = (improved.length ? improved : limits).slice(0, MAX_ITEMS);
  const more = newItems.length ? Math.max(0, newItems.length - MAX_ITEMS) : limits.length - shown.length;
  const onRequest = isCustomQuotePlan(plan);

  return (
    <article
      className={cn(
        'relative flex flex-col rounded-3xl border bg-card p-5 shadow-sm transition-shadow sm:p-6',
        badge === 'current' && 'border-blue-500 ring-2 ring-blue-500/40',
        badge === 'selected' && 'border-primary ring-2 ring-primary/40',
        badge === 'recommended' && 'border-primary/40 shadow-lg shadow-primary/5',
        badge === 'expired' && 'border-red-500/50',
        !badge && 'border-border hover:shadow-md',
      )}
    >
      {badge && (
        <span
          className={cn(
            'absolute -top-3 left-5 inline-flex items-center gap-1 rounded-full px-3 py-1 text-[10px] font-bold uppercase tracking-widest',
            BADGE[badge].className,
          )}
        >
          {badge === 'recommended' && <Star className="h-3 w-3" aria-hidden />}
          {BADGE[badge].text}
        </span>
      )}

      <h3 className="font-display text-xl font-bold text-foreground">{name}</h3>
      {plan.description && <p className="mt-1 line-clamp-2 min-h-10 text-sm text-muted-foreground">{plan.description}</p>}

      <div className="mt-4">
        {onRequest ? (
          <p className="text-3xl font-black tracking-tight text-foreground">On request</p>
        ) : (
          <p className="flex flex-wrap items-baseline gap-x-1">
            <span className="text-3xl font-black tabular-nums tracking-tight text-foreground">{fmtMoney(plan.basePrice ?? 0, plan.currency || 'KES')}</span>
            <span className="text-sm font-medium text-muted-foreground">{kind === 'ONE_TIME' ? 'once' : '/ month'}</span>
          </p>
        )}
        {onRequest ? (
          <p className="mt-1.5 text-xs text-muted-foreground">The price is agreed with each business.</p>
        ) : kind === 'ONE_TIME' ? (
          <p className="mt-1.5 text-xs text-muted-foreground">One-time licence, yours to keep.</p>
        ) : offer?.rows.length ? (
          <QuoteBill rows={offer.rows} className="mt-3" />
        ) : setupFee > 0 && !offer ? (
          <p className="mt-2 inline-flex flex-wrap items-center gap-x-1.5 rounded-full bg-muted px-2.5 py-1 text-xs text-muted-foreground">
            <span>Onboarding {fmtMoney(setupFee, plan.currency || 'KES')}</span>
            <span aria-hidden>·</span>
            <span className="font-semibold text-green-700 dark:text-green-400">free on {waiverMonths(plan)}+ months</span>
          </p>
        ) : (
          <p className="mt-2 text-xs text-muted-foreground">No onboarding fee</p>
        )}
        {kind !== 'ONE_TIME' && !onRequest && paidMonths(plan, 12) < 12 && (
          <p className="mt-1.5 text-xs font-medium text-green-700 dark:text-green-400">
            Pay 12 months upfront, get {12 - paidMonths(plan, 12)} free
          </p>
        )}
      </div>

      <div className="mt-5 flex-1 space-y-2 border-t border-border pt-4">
        <p className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground">
          {newItems.length ? 'New for you' : prevPlan ? `Everything in ${planTierLabel(prevPlan.planCode, group)}, plus` : 'What you get'}
        </p>
        <ul className="space-y-1.5">
          {newItems.length
            ? newItems.slice(0, MAX_ITEMS).map((item) => <Item key={item}>{item}</Item>)
            : shown.map(([key, val]) => {
                const info = limitInfo[key];
                const label = info ? `${info.label}${info.unit ? ` ${info.unit}` : ''}` : key.replace(/_/g, ' ');
                return (
                  <Item key={key}>
                    <span className="font-semibold">{val === -1 ? 'Unlimited' : Number(val).toLocaleString()}</span> {label}
                  </Item>
                );
              })}
        </ul>
        {more > 0 && <p className="pl-6 text-xs text-muted-foreground">+{more} more {newItems.length ? 'new' : 'included'}</p>}
        {offer?.included && <p className="text-xs font-medium text-green-700 dark:text-green-400">{offer.included}</p>}
      </div>

      <Button
        onClick={cta.onClick}
        disabled={cta.disabled}
        aria-describedby={cta.note ? noteId : undefined}
        variant={cta.tone === 'outline' ? 'outline' : cta.tone === 'danger' ? 'destructive' : 'primary'}
        className={cn(
          'mt-6 h-11 w-full rounded-xl font-semibold',
          cta.tone === 'current' && 'border border-blue-200 bg-blue-50 text-blue-800 hover:bg-blue-50 dark:border-blue-800 dark:bg-blue-950/50 dark:text-blue-200',
        )}
      >
        {cta.label}
        {!cta.disabled && <ChevronRight className="h-4 w-4" aria-hidden />}
      </Button>
      {cta.note && (
        <p id={noteId} className="mt-2 text-xs text-muted-foreground">
          {cta.note}
        </p>
      )}
    </article>
  );
}
