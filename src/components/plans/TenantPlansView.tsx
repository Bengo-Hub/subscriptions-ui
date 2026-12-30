'use client';

import { useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { Info, Layers, Package } from 'lucide-react';
import { fetchTenantBySlug } from '@/lib/tenant-api';
import { cn } from '@/lib/utils';
import { PageContainer, PageHeader } from '@/components/ui/page-header';
import { PlanCard, type PlanBadge, type PlanCta, type PlanOffer } from '@/components/plans/PlanCard';
import { PlanComparison } from '@/components/plans/PlanComparison';
import { useTakePlan } from '@/components/plans/use-take-plan';
import { usePlanQuotes } from '@/hooks/usePlanQuotes';
import { useAllPlans, useCatalogMaps } from '@/hooks/usePlans';
import { useCurrentSubscription } from '@/hooks/useSubscription';
import { addOnRuleNote, subscriptionAddOns } from '@/lib/billing/addons';
import type { PlanQuote } from '@/lib/api/plan-quotes';
import { fmtDate, fmtMoney } from '@/lib/billing/format';
import { includedNote, isOpenQuote, newItemLabels, quoteFor, quoteNote, quoteRows } from '@/lib/billing/plan-quotes';
import {
  USECASE_GROUPS,
  groupLabel,
  isCustomQuotePlan,
  isOneTimePlan,
  isRecommended,
  planAction,
  planGroup,
  planService,
  plansForTenant,
  previousTier,
  visibleGroups,
  type BillingKind,
  type Plan,
} from '@/lib/plans/catalog';

const SALES_EMAIL = 'sales@codevertexafrica.com';

const STATUS_STYLE: Record<string, string> = {
  ACTIVE: 'bg-green-500/10 text-green-700 dark:text-green-400',
  TRIAL: 'bg-blue-500/10 text-blue-700 dark:text-blue-400',
  EXPIRED: 'bg-red-500/10 text-red-700 dark:text-red-400',
};

/**
 * Tenant plan picker. Product and billing type sit on one sticky toolbar row (they were two
 * stacked rows plus a banner); the billing-period note is a short hint in that row.
 */
export function TenantPlansView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const serviceParam = searchParams.get('service');
  const highlight = searchParams.get('plan');
  const onlyLinked = searchParams.get('only') === '1';
  const [pickedGroup, setPickedGroup] = useState('');
  // Null until the tenant picks: a linked one-time plan (?plan=..._ONE_TIME) opens on licences.
  const [kind, setKind] = useState<BillingKind | null>(null);

  // The tenant's use case decides which plan groups are relevant.
  const { data: tenantBrand } = useQuery({
    queryKey: ['tenant-brand'],
    queryFn: () => {
      const slug = typeof window !== 'undefined' ? localStorage.getItem('tenant_slug') : null;
      return slug ? fetchTenantBySlug(slug) : Promise.resolve(null);
    },
    staleTime: 300_000,
  });
  const useCase = (tenantBrand?.useCase ?? 'other').toLowerCase();

  const { data: currentSub } = useCurrentSubscription();
  const addOns = useMemo(() => subscriptionAddOns(currentSub), [currentSub]);
  // A running subscription gets every plan priced for it: what the plan does, the bill after it and
  // what is due now. Without one, plans sell at list price through checkout.
  const running = (currentSub?.status === 'ACTIVE' || currentSub?.status === 'TRIAL') && !currentSub.is_perpetual;
  const { data: quotes, isLoading: quotesLoading } = usePlanQuotes(running);
  const take = useTakePlan({ currentSub, quotes });
  const { data: plansData, isLoading } = useAllPlans();
  const maps = useCatalogMaps();

  // Public plans only: is_public=false rows (e.g. annual support plans) are sold by the platform.
  const allPlans = useMemo(() => (plansData ?? []).filter((p) => p.isPublic !== false), [plansData]);

  // Visible groups: those relevant to the use case, plus whatever the tenant already has or can add.
  const subscribed = [currentSub?.plan_code, ...addOns.filter((a) => a.status !== 'inactive').map((a) => a.plan_code)]
    .filter((c): c is string => !!c)
    .map(planGroup);
  const allowed = USECASE_GROUPS[useCase];
  // Links arrive with a service tag (?service=pos, from auth-ui and the apps) or a plan-code prefix
  // (?service=powersuite). A tag resolves through the plans that carry it, so pos opens PowerSuite
  // and hospital opens Codevertex Afya. A linked plan code decides the group when service is absent.
  const highlightPlan = highlight ? allPlans.find((p) => p.planCode === highlight) : undefined;
  const paramGroup = serviceParam
    ? (() => {
        const tagged = allPlans.find((p) => p.serviceTag?.toLowerCase() === serviceParam.toLowerCase());
        return tagged ? planGroup(tagged.planCode) : planGroup(serviceParam.replace(/-/g, '_').toUpperCase() + '_');
      })()
    : highlightPlan
      ? planGroup(highlightPlan.planCode)
      : null;
  const groups = visibleGroups(
    allPlans.map((p) => planGroup(p.planCode)),
    { allowed, subscribed, linked: paramGroup, only: onlyLinked, canAdd: running },
  );
  const group = pickedGroup && groups.includes(pickedGroup) ? pickedGroup : paramGroup && groups.includes(paramGroup) ? paramGroup : groups[0] ?? 'ORDERING';

  // The plan being paid for, not a trial plan: the trial tier still shows as an upgrade.
  const currentCode = currentSub?.upgrade_trial?.base_plan_code ?? currentSub?.plan_code ?? null;
  const status = currentSub?.status ?? null;
  const hasOneTime = allPlans.some((p) => planGroup(p.planCode) === group && isOneTimePlan(p));
  const wantedKind: BillingKind = kind ?? (highlightPlan && isOneTimePlan(highlightPlan) ? 'ONE_TIME' : 'RECURRING');
  const effectiveKind: BillingKind = wantedKind === 'ONE_TIME' && !hasOneTime ? 'RECURRING' : wantedKind;
  const plans = plansForTenant(allPlans, group, effectiveKind, useCase, currentCode);
  const currentPlan = allPlans.find((p) => p.planCode === currentCode);
  const addOnPlans = useMemo(
    () => addOns.filter((a) => a.status !== 'inactive').map((a) => allPlans.find((p) => p.planCode === a.plan_code)).filter((p): p is Plan => !!p),
    [addOns, allPlans],
  );

  const badgeFor = (p: Plan): PlanBadge => {
    if (p.planCode === currentCode) return status === 'EXPIRED' ? 'expired' : 'current';
    if (p.planCode === highlight) return 'selected';
    return isRecommended(p.planCode) ? 'recommended' : null;
  };

  const currentName = currentPlan?.name ?? 'your plan';

  /** The button for a plan the API priced for this business. */
  const quotedCta = (p: Plan, q: PlanQuote): PlanCta => {
    const go = (path: string) => () => router.push(`${path}?plan=${p.planCode}`);
    const note = quoteNote(q, { planName: p.name, currentName, currentCode: quotes?.plan_code, currency: quotes?.currency });
    // A plan of the business's own kind that a bigger plan took in: it can go back to it.
    const canGoBack = p.basePrice > 0 && planGroup(p.planCode) !== subscribed[0] && !!allowed?.includes(planGroup(p.planCode));
    switch (q.action) {
      case 'current':
        return { label: 'Your current plan', disabled: true, tone: 'current' };
      case 'added':
      case 'covered':
        if (canGoBack) {
          return {
            label: 'Go back to this plan',
            onClick: go('/downgrade'),
            tone: 'outline',
            note: `${q.action === 'added' ? 'It is on your plan now.' : note} Going back ends ${currentName} on ${fmtDate(quotes?.renewal_date)}.`,
          };
        }
        return q.action === 'added'
          ? { label: 'On your plan', disabled: true, tone: 'current', note: 'Added to your plan. Manage it on the billing page.' }
          : { label: 'Already in your plan', disabled: true, tone: 'current', note };
      case 'upgrade':
        // A higher tier of the same product has its own page, with the free trial when there is one.
        return q.reason === 'same_service'
          ? { label: 'Upgrade', onClick: go('/upgrade'), tone: 'primary', note }
          : { label: 'Upgrade to this plan', onClick: () => take.open(p), tone: 'primary', note };
      case 'downgrade':
        return { label: 'Downgrade', onClick: go('/downgrade'), tone: 'outline', note };
      case 'add_on':
        return { label: q.reason === 'resume' ? 'Keep this plan' : 'Add to my plan', onClick: () => take.open(p), tone: 'primary', note };
      default:
        return q.reason === 'invoice_outstanding'
          ? { label: 'Pay your bill first', onClick: () => router.push('/billing'), tone: 'outline', note }
          : { label: 'Not available', disabled: true, tone: 'current', note };
    }
  };

  const ctaFor = (p: Plan, badge: PlanBadge): PlanCta => {
    const go = (path: string) => () => router.push(`${path}?plan=${p.planCode}`);
    if (isCustomQuotePlan(p) && p.planCode !== currentCode) {
      return {
        label: 'Contact sales',
        onClick: () => window.location.assign(`mailto:${SALES_EMAIL}?subject=${encodeURIComponent(p.name)}`),
        tone: 'outline',
        note: 'Tell us about your business and we send you a quote.',
      };
    }
    if (running && !isOneTimePlan(p)) {
      if (quotesLoading) return { label: 'Checking your price', disabled: true, tone: 'outline' };
      const q = quoteFor(quotes, p.planCode);
      if (q) return quotedCta(p, q);
    }
    const action = planAction(p, {
      currentCode,
      currentPlan,
      status,
      isPerpetual: currentSub?.is_perpetual,
      addOns,
      hasSubscription: !!currentSub,
      addOnPlans,
    });
    switch (action) {
      case 'current':
        return { label: 'Your current plan', disabled: true, tone: 'current' };
      case 'expired':
        return { label: 'Renew this plan', onClick: go('/subscribe'), tone: 'danger' };
      case 'added':
        return { label: 'On your plan', disabled: true, tone: 'current', note: 'Added to your plan. Manage it on the billing page.' };
      case 'covered':
        return { label: 'Already in your plan', disabled: true, tone: 'current', note: `Your ${currentPlan?.name ?? 'plan'} already includes everything in this plan.` };
      case 'add_on':
        return { label: 'Add to my plan', onClick: () => take.open(p), tone: 'primary', note: addOnRuleNote(p, currentSub ?? { status: null }) };
      case 'upgrade':
        return { label: 'Upgrade', onClick: go('/upgrade'), tone: 'primary' };
      case 'downgrade':
        return { label: 'Downgrade', onClick: go('/downgrade'), tone: 'outline' };
      default:
        return { label: currentSub ? 'Subscribe' : 'Get started', onClick: go('/subscribe'), tone: badge === 'recommended' ? 'primary' : 'outline' };
    }
  };

  /** What the plan means for this business: its bill, and what is new next to what it has. */
  const offerFor = (p: Plan): PlanOffer | undefined => {
    const q = running && !isOneTimePlan(p) ? quoteFor(quotes, p.planCode) : undefined;
    if (!q || !quotes) return undefined;
    const otherProduct = !!currentPlan && planService(p) !== planService(currentPlan);
    return {
      rows: isOpenQuote(q) ? quoteRows(q, quotes) : [],
      included: otherProduct && isOpenQuote(q) ? includedNote(q) : undefined,
      newItems: otherProduct && isOpenQuote(q) ? newItemLabels(q, maps) : undefined,
    };
  };

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Plans"
        icon={Layers}
        title="Choose your plan"
        description="Upgrade, downgrade or cancel any time."
        actions={
          currentSub ? (
            <div className="flex items-center gap-3 rounded-2xl border border-border bg-card px-4 py-2.5">
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Current plan</p>
                <p className="truncate text-sm font-bold text-foreground">{currentSub.plan_name}</p>
                {!!quotes?.quotes.length && (
                  <p className="text-xs tabular-nums text-muted-foreground">{fmtMoney(quotes.monthly_now, quotes.currency)} a month before VAT</p>
                )}
              </div>
              <span className={cn('rounded-full px-2 py-0.5 text-[10px] font-bold uppercase', STATUS_STYLE[status ?? ''] ?? 'bg-muted text-muted-foreground')}>
                {status ?? 'Unknown'}
              </span>
            </div>
          ) : undefined
        }
      />

      {/* One toolbar row: product on the left, billing type on the right; scrolls on phones. */}
      <div className="sticky top-16 z-20 -mx-4 border-y border-border bg-background/90 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
        <div className="flex flex-wrap items-center gap-3">
          {groups.length > 1 && (
          <div role="tablist" aria-label="Product" className="flex max-w-full gap-1 overflow-x-auto rounded-2xl border border-border bg-muted/50 p-1 scrollbar-hide">
            {groups.map((g) => (
              <button
                key={g}
                type="button"
                role="tab"
                aria-selected={group === g}
                onClick={() => setPickedGroup(g)}
                className={cn(
                  'shrink-0 whitespace-nowrap rounded-xl px-4 py-2 text-sm font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                  group === g ? 'bg-card text-foreground shadow-sm ring-1 ring-border' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {groupLabel(g)}
              </button>
            ))}
          </div>
          )}

          {hasOneTime && (
            <div role="tablist" aria-label="Billing type" className="flex gap-1 rounded-2xl border border-border bg-muted/50 p-1">
              {(['RECURRING', 'ONE_TIME'] as BillingKind[]).map((k) => (
                <button
                  key={k}
                  type="button"
                  role="tab"
                  aria-selected={effectiveKind === k}
                  onClick={() => setKind(k)}
                  className={cn(
                    'whitespace-nowrap rounded-xl px-4 py-2 text-sm font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                    effectiveKind === k ? 'bg-card text-foreground shadow-sm ring-1 ring-border' : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {k === 'RECURRING' ? 'Subscription' : 'One-time licence'}
                </button>
              ))}
            </div>
          )}

          {effectiveKind === 'RECURRING' && (
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground lg:ml-auto">
              <Info className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden />
              Pay monthly, or for 6 or 12 months at checkout. 6+ months: no onboarding fee (3+ on Lite). Where shown, 12 months upfront gets 2 months free.
            </p>
          )}
        </div>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-96 animate-pulse rounded-3xl bg-muted" />
          ))}
        </div>
      ) : plans.length === 0 ? (
        <div className="py-20 text-center text-muted-foreground">
          <Package className="mx-auto mb-4 h-12 w-12 opacity-30" aria-hidden />
          <p className="font-medium">No plans available here yet.</p>
        </div>
      ) : (
        <div
          className={cn(
            'grid gap-6 pt-3',
            plans.length === 1 ? 'max-w-md grid-cols-1' : plans.length === 2 ? 'max-w-3xl grid-cols-1 sm:grid-cols-2' : 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-3',
          )}
        >
          {plans.map((p, i) => {
            const badge = badgeFor(p);
            return (
              <PlanCard
                key={p.id}
                plan={p}
                prevPlan={previousTier(plans, i)}
                group={group}
                kind={effectiveKind}
                badge={badge}
                cta={ctaFor(p, badge)}
                limitInfo={maps.limitInfo}
                offer={offerFor(p)}
              />
            );
          })}
        </div>
      )}

      {!isLoading && maps.comparisonFeatures.length > 0 && <PlanComparison plans={plans} group={group} maps={maps} />}

      {effectiveKind === 'RECURRING' && !isLoading && plans.length > 0 && (
        <p className="rounded-2xl border border-border bg-card p-4 text-sm text-muted-foreground">
          Going over a limit? With extra usage switched on you only pay for what you use beyond your plan, at the rates shown above.
          For larger businesses, <a className="font-semibold text-primary underline-offset-2 hover:underline" href={`mailto:${SALES_EMAIL}`}>contact us</a>.
        </p>
      )}

      {take.dialogs}
    </PageContainer>
  );
}
