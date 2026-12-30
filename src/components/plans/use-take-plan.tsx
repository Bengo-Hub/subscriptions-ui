'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { getTerms } from '@/lib/api/subscriptions';
import type { PlanQuotes } from '@/lib/api/plan-quotes';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { QuoteBill } from '@/components/plans/QuoteBill';
import { useBillPayment } from '@/components/billing/use-bill-payment';
import { useAddPlanToSubscription } from '@/hooks/useSubscription';
import { useAuthStore } from '@/store/auth';
import { addOnRuleNote, breakdownLines, parseAddPlanResult, type AddPlanResult } from '@/lib/billing/addons';
import { fmtMoney } from '@/lib/billing/format';
import { includedNote, quoteFor, quoteNote, quoteRows } from '@/lib/billing/plan-quotes';
import type { CurrentSubscription, Plan } from '@/lib/plans/catalog';

/**
 * Taking a plan on top of, or in place of, a running one: a dialog with the effect and the bill
 * (the API's quote) and the terms, then the payment when something is due. Render `dialogs` once
 * and call `open` with the plan.
 */
export function useTakePlan({ currentSub, quotes }: { currentSub?: CurrentSubscription | null; quotes?: PlanQuotes | null }) {
  const router = useRouter();
  const { data: terms } = useQuery({ queryKey: ['terms'], queryFn: getTerms, staleTime: 10 * 60_000, enabled: !!currentSub });
  const addPlan = useAddPlanToSubscription();
  const email = useAuthStore((s) => s.user?.email);
  const pay = useBillPayment({ customerEmail: email });
  // The plan being confirmed, the terms box, and the API's answer when it asks for payment.
  const [plan, setPlan] = useState<Plan | null>(null);
  const [termsOk, setTermsOk] = useState(false);
  const [charge, setCharge] = useState<{ plan: Plan; result: AddPlanResult } | null>(null);

  const currentName = currentSub?.plan_name ?? 'your plan';
  const quote = plan ? quoteFor(quotes, plan.planCode) : undefined;
  const upgrade = quote?.action === 'upgrade';
  const resume = quote?.reason === 'resume';
  const included = quote && !resume ? includedNote(quote) : '';

  const confirm = () => {
    if (!plan || !terms?.version) return;
    addPlan.mutate(
      { planCode: plan.planCode, termsVersion: terms.version },
      {
        onSuccess: (res) => {
          setPlan(null);
          const result = parseAddPlanResult(res);
          if (result.payment.kind === 'none') {
            toast.success(result.outcome === 'main_plan' ? `${plan.name} is now your main plan.` : `${plan.name} is on your plan.`);
            return;
          }
          setCharge({ plan, result });
        },
        // A 409 ("already covered by your plan") is an answer, not a failure: the hook shows the
        // API's message and refreshes the page, so the dialog closes.
        onError: (e: any) => {
          if (e?.response?.status === 409) setPlan(null);
        },
      },
    );
  };

  const payment = charge?.result.payment;
  const amount = payment?.kind === 'intent' || payment?.kind === 'invoice' ? payment.amount : charge?.result.breakdown?.charged;
  const payCharge = () => {
    if (!charge) return;
    const due = charge.result.payment;
    setCharge(null);
    if (due.kind === 'intent') {
      pay.openIntent({ intentId: due.intentId, initiateUrl: due.initiateUrl, amount: due.amount, label: charge.plan.name, referenceType: 'subscription' });
    } else if (due.kind === 'redirect') {
      window.location.assign(due.url);
    } else {
      router.push('/billing');
    }
  };

  const dialogs = (
    <>
      <ConfirmDialog
        open={!!plan}
        variant="info"
        title={upgrade ? `Upgrade to ${plan?.name}?` : resume ? `Keep ${plan?.name}?` : `Add ${plan?.name ?? 'this plan'} to your plan?`}
        description={
          !plan
            ? undefined
            : quote
              ? quoteNote(quote, { planName: plan.name, currentName, currentCode: quotes?.plan_code, currency: quotes?.currency })
              : addOnRuleNote(plan, currentSub ?? { status: null })
        }
        confirmLabel={upgrade ? 'Upgrade now' : resume ? 'Keep it' : 'Add to my plan'}
        pending={addPlan.isPending}
        confirmDisabled={!termsOk || !terms?.version}
        onCancel={() => setPlan(null)}
        onConfirm={confirm}
      >
        <div className="space-y-3 text-sm text-muted-foreground">
          {included && <p>{included}</p>}
          {quote && quotes && <QuoteBill rows={quoteRows(quote, quotes)} />}
          <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border border-border p-3 text-foreground">
            <input
              type="checkbox"
              checked={termsOk}
              onChange={(e) => setTermsOk(e.target.checked)}
              className="mt-0.5 h-5 w-5 shrink-0 accent-primary"
            />
            <span>I accept the subscription Terms and Conditions{terms?.version ? ` (version ${terms.version})` : ''}.</span>
          </label>
        </div>
      </ConfirmDialog>

      <ConfirmDialog
        open={!!charge}
        variant="info"
        title={charge?.result.outcome === 'main_plan' ? `${charge.plan.name} is your main plan` : `${charge?.plan.name ?? 'Your add-on'} is on your plan`}
        description="You pay for the days to your renewal date. From then on it is on your normal bill."
        confirmLabel={
          payment?.kind === 'invoice'
            ? 'Go to billing to pay'
            : amount != null
              ? `Pay ${fmtMoney(amount, charge?.result.breakdown?.currency ?? 'KES')}`
              : 'Continue to payment'
        }
        cancelLabel="Pay later"
        onCancel={() => {
          setCharge(null);
          toast.message('Not paid yet. Anything due shows on your billing page.');
        }}
        onConfirm={payCharge}
      >
        {charge?.result.breakdown ? (
          <dl className="space-y-1.5 rounded-xl border border-border p-3 text-sm">
            {breakdownLines(charge.result.breakdown).map((l) => (
              <div key={l.label} className="flex justify-between gap-3">
                <dt className="text-muted-foreground">{l.label}</dt>
                <dd className="font-medium tabular-nums text-foreground">{l.value}</dd>
              </div>
            ))}
          </dl>
        ) : amount != null ? (
          <p className="text-sm text-foreground">
            Amount due now: <span className="font-semibold tabular-nums">{fmtMoney(amount)}</span>
          </p>
        ) : null}
      </ConfirmDialog>

      {pay.modal}
    </>
  );

  return {
    open: (p: Plan) => {
      setTermsOk(false);
      setPlan(p);
    },
    dialogs,
  };
}
