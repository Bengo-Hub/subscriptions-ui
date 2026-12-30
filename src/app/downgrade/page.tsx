'use client';

import { Button } from '@/components/ui/base';
import { PageContainer, PageHeader, SectionCard } from '@/components/ui/page-header';
import { QuoteBill } from '@/components/plans/QuoteBill';
import { usePlanQuotes } from '@/hooks/usePlanQuotes';
import { useAllPlans, useCatalogMaps } from '@/hooks/usePlans';
import { useCurrentSubscription } from '@/hooks/useSubscription';
import { useChangePlan } from '@/hooks/useUpgradeTrial';
import { subscriptionAddOns } from '@/lib/billing/addons';
import { fmtDate, fmtMoney } from '@/lib/billing/format';
import { quoteFor, quoteNote, quoteRows } from '@/lib/billing/plan-quotes';
import { planLosses, type Plan } from '@/lib/plans/catalog';
import { useAuthStore } from '@/store/auth';
import { ArrowLeft, ArrowRight, CalendarClock, Loader2, TrendingDown, X } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';

function Waiting({ text }: { text: string }) {
  return (
    <div className="min-h-[60vh] flex flex-col items-center justify-center p-6 text-center">
      <Loader2 className="h-10 w-10 text-primary animate-spin mb-4" />
      <h2 className="text-xl font-bold">{text}</h2>
    </div>
  );
}

function BackToPlans() {
  return (
    <Link href="/plans" className="inline-flex items-center text-sm font-semibold text-muted-foreground hover:text-primary transition-colors">
      <ArrowLeft className="h-4 w-4 mr-2" /> Back to Plans
    </Link>
  );
}

function Notice({ title, text, action }: { title: string; text: string; action?: { label: string; href: string } }) {
  return (
    <PageContainer className="max-w-3xl">
      <BackToPlans />
      <PageHeader title={title} description={text} />
      {action && (
        <Link href={action.href}>
          <Button variant="primary">{action.label}</Button>
        </Link>
      )}
    </PageContainer>
  );
}

function PlanBox({ label, plan }: { label: string; plan?: Plan }) {
  return (
    <div className="min-w-0 flex-1 rounded-xl border border-border bg-muted/40 p-3 text-center sm:p-4">
      <p className="text-xs font-semibold text-muted-foreground">{label}</p>
      <p className="mt-0.5 font-bold text-foreground">{plan?.name ?? 'Your plan'}</p>
      {plan && <p className="mt-0.5 text-sm tabular-nums text-muted-foreground">{fmtMoney(plan.basePrice, plan.currency)} a month</p>}
    </div>
  );
}

/**
 * Move to a cheaper plan: what the business gives up, what the bill becomes and when it starts. A
 * paid plan runs to its renewal date first; on a trial the change starts at once.
 */
function DowngradeReview({ planCode }: { planCode: string }) {
  const router = useRouter();
  const [confirmed, setConfirmed] = useState(false);
  const { data: plans, isLoading: plansLoading } = useAllPlans();
  const { data: sub, isLoading: subLoading } = useCurrentSubscription();
  const { data: quotes, isLoading: quotesLoading } = usePlanQuotes(!!sub);
  const maps = useCatalogMaps();
  const changePlan = useChangePlan();

  if (plansLoading || subLoading || quotesLoading) return <Waiting text="Loading your plan" />;

  const byCode = (code?: string | null) => plans?.find((p) => p.planCode === code);
  const target = byCode(planCode);
  if (!target) return <Notice title="Plan not found" text="This plan is not available. Please pick one on the plans page." />;
  // During an upgrade trial plan_code is the trial plan; the plan being paid for is the base plan.
  const current = byCode(sub?.upgrade_trial?.base_plan_code ?? sub?.plan_code);
  const running = sub?.status === 'ACTIVE' || sub?.status === 'TRIAL';
  if (!sub || !running) {
    return (
      <Notice
        title={target.name}
        text={sub ? `Your plan has ended, so you can start ${target.name} now.` : `You have no plan yet, so you can start ${target.name} now.`}
        action={{ label: 'Continue', href: `/subscribe?plan=${target.planCode}` }}
      />
    );
  }

  const quote = quoteFor(quotes, target.planCode);
  if (quote && ['current', 'contact_sales', 'unavailable'].includes(quote.action)) {
    return <Notice title={target.name} text={quote.message ?? 'This plan cannot be taken now.'} />;
  }
  const currentName = current?.name ?? sub.plan_name;
  // A paid plan runs to its renewal first. On a trial nothing is paid for yet, so the change is made at once.
  const startsNow = quote?.action === 'downgrade' ? !quote.starts_at : sub.status === 'TRIAL';
  const when = startsNow ? 'today' : `on ${fmtDate(sub.current_period_end)}`;

  const live = subscriptionAddOns(sub).filter((a) => a.status !== 'inactive');
  const plansOf = (addOns: typeof live) => addOns.map((a) => byCode(a.plan_code)).filter((p): p is Plan => !!p);
  const losses = planLosses(
    [...(current ? [current] : []), ...plansOf(live)],
    [target, ...plansOf(live.filter((a) => !a.cancel_at_period_end))],
    maps,
  );
  const losesSomething = losses.features.length > 0 || losses.limits.length > 0;

  return (
    <PageContainer className="max-w-5xl">
      <BackToPlans />
      <PageHeader
        eyebrow="Plan change"
        icon={TrendingDown}
        title={`Move to ${target.name}`}
        description="See what changes before you confirm."
      />

      <div className="grid items-start gap-6 lg:grid-cols-5">
        <div className="space-y-6 lg:col-span-3">
          <div className="flex items-center gap-3">
            <PlanBox label="From" plan={current} />
            <ArrowRight className="h-5 w-5 shrink-0 text-muted-foreground" aria-label="to" />
            <PlanBox label="To" plan={target} />
          </div>

          <SectionCard title="What you give up" description={losesSomething ? `You have these until ${target.name} starts.` : undefined} icon={X}>
            {!losesSomething && <p className="text-sm text-muted-foreground">{target.name} has everything you use now.</p>}
            {losses.features.length > 0 && (
              <ul className="grid gap-2 sm:grid-cols-2">
                {losses.features.map((label) => (
                  <li key={label} className="flex items-start gap-2 text-sm text-foreground">
                    <X className="mt-0.5 h-4 w-4 shrink-0 text-red-500" aria-hidden />
                    {label}
                  </li>
                ))}
              </ul>
            )}
            {losses.limits.length > 0 && (
              <dl className={losses.features.length ? 'mt-5 space-y-2 border-t border-border pt-5' : 'space-y-2'}>
                {losses.limits.map((l) => (
                  <div key={l.label} className="flex items-center justify-between gap-3 text-sm">
                    <dt className="text-muted-foreground">{l.label}</dt>
                    <dd className="flex shrink-0 items-center gap-2 font-semibold tabular-nums">
                      <span className="text-muted-foreground">{l.from}</span>
                      <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" aria-label="to" />
                      <span className="text-foreground">{l.to}</span>
                    </dd>
                  </div>
                ))}
              </dl>
            )}
          </SectionCard>
        </div>

        <div className="lg:col-span-2 lg:sticky lg:top-20">
          <SectionCard title="Confirm the change" icon={CalendarClock}>
            <div className="space-y-4 text-sm">
              <p className="text-muted-foreground">
                {quote?.action === 'downgrade'
                  ? quoteNote(quote, { planName: target.name, currentName, currentCode: quotes?.plan_code, currency: quotes?.currency })
                  : `${target.name} becomes your main plan ${when} and ${currentName} ends that day.`}
              </p>
              {quote?.action === 'downgrade' && quotes && (
                <QuoteBill rows={[{ label: 'Your bill a month today', value: fmtMoney(quotes.monthly_now, quotes.currency) }, ...quoteRows(quote, quotes)]} />
              )}
              <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border border-border p-3 text-foreground">
                <input
                  type="checkbox"
                  checked={confirmed}
                  onChange={(e) => setConfirmed(e.target.checked)}
                  className="mt-0.5 h-5 w-5 shrink-0 accent-primary"
                />
                <span>{losesSomething ? `I know what my business gives up when ${target.name} starts.` : `I want to move to ${target.name}.`}</span>
              </label>
              <Button
                variant="primary"
                className="w-full"
                disabled={!confirmed || changePlan.isPending}
                onClick={() => changePlan.mutate(target.planCode, { onSuccess: () => router.push('/billing') })}
              >
                {changePlan.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                {startsNow ? 'Change my plan now' : `Change my plan ${when}`}
              </Button>
              <Link href="/plans" className="block">
                <Button variant="ghost" className="w-full">Keep {currentName}</Button>
              </Link>
              {!startsNow && <p className="text-xs text-muted-foreground">You can cancel the change on the billing page until then.</p>}
            </div>
          </SectionCard>
        </div>
      </div>
    </PageContainer>
  );
}

function DowngradeContent() {
  const router = useRouter();
  const planCode = useSearchParams().get('plan');
  const status = useAuthStore((s) => s.status);
  const redirectToSSO = useAuthStore((s) => s.redirectToSSO);

  useEffect(() => {
    if (status === 'idle') redirectToSSO(window.location.pathname + window.location.search);
    else if (!planCode) router.push('/plans');
  }, [planCode, status, router, redirectToSSO]);

  if (status !== 'authenticated' || !planCode) return <Waiting text="Loading" />;
  return <DowngradeReview planCode={planCode} />;
}

export default function DowngradePage() {
  return (
    <Suspense fallback={<Waiting text="Loading" />}>
      <DowngradeContent />
    </Suspense>
  );
}
