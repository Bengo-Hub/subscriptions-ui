'use client';

import { useState } from 'react';
import { Layers, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button, Card, CardContent, CardHeader } from '@/components/ui/base';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { QuoteBill } from '@/components/plans/QuoteBill';
import { useRemoveTenantAddOn, useTakePlanForTenant, useTenantPlanQuotes } from '@/hooks/usePlanQuotes';
import { useAllPlans } from '@/hooks/usePlans';
import { addOnPriceLabel, addOnRenewalNote, canRemoveAddOn, parseAddPlanResult } from '@/lib/billing/addons';
import { fmtDate, fmtMoney } from '@/lib/billing/format';
import { includedNote, isOpenQuote, quoteFor, quoteNote, quoteRows } from '@/lib/billing/plan-quotes';
import { groupLabel, planGroup, sortGroups } from '@/lib/plans/catalog';
import type { SubscriptionAddOn } from '@/types/subscription';

/**
 * One business's plans, for the platform owner: what it pays a month, its add-ons, and taking any
 * plan for it with the rules and prices the business gets on its own plans page.
 */
export function TenantPlansPanel({ tenantId, addOns }: { tenantId: string; addOns: SubscriptionAddOn[] }) {
  const [planCode, setPlanCode] = useState('');
  const [billNow, setBillNow] = useState(true);
  const [confirming, setConfirming] = useState(false);
  const [removing, setRemoving] = useState<SubscriptionAddOn | null>(null);
  const { data: quotes, isLoading, isError } = useTenantPlanQuotes(tenantId);
  const { data: plans } = useAllPlans();
  const takePlan = useTakePlanForTenant();
  const removeAddOn = useRemoveTenantAddOn();

  const byCode = (code?: string | null) => plans?.find((p) => p.planCode === code);
  const open = (quotes?.quotes ?? []).filter(isOpenQuote).flatMap((q) => byCode(q.plan_code) ?? []);
  const groups = sortGroups([...new Set(open.map((p) => planGroup(p.planCode)))]);
  const plan = open.find((p) => p.planCode === planCode);
  const quote = plan ? quoteFor(quotes, plan.planCode) : undefined;
  const currentName = byCode(quotes?.plan_code)?.name ?? 'the current plan';
  const note = quote && plan ? quoteNote(quote, { planName: plan.name, currentName, currentCode: quotes?.plan_code, currency: quotes?.currency }) : '';
  // Only a change that starts today on a paid plan has days left to bill.
  const canBillNow = !!quote && !quote.starts_at && quote.reason !== 'resume' && quotes?.status === 'ACTIVE';
  const live = addOns.filter((a) => a.status !== 'inactive');

  const take = () => {
    if (!plan) return;
    takePlan.mutate(
      { tenantId, planCode: plan.planCode, billNow },
      {
        onSuccess: (res) => {
          const { payment } = parseAddPlanResult(res);
          const amount = payment.kind === 'intent' || payment.kind === 'invoice' ? payment.amount : undefined;
          toast.success(amount ? `${plan.name} is set. An invoice of ${fmtMoney(amount, quotes?.currency)} is on the billing page.` : `${plan.name} is set. Nothing was billed today.`);
          setPlanCode('');
          setBillNow(true);
        },
        onSettled: () => setConfirming(false),
      },
    );
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2">
          <Layers className="h-4 w-4 text-primary" />
          <h2 className="font-semibold">Plans and add-ons</h2>
        </div>
        {quotes?.plan_code && (
          <p className="mt-1 text-xs text-muted-foreground">
            {fmtMoney(quotes.monthly_now, quotes.currency)} a month before VAT. Renews on {fmtDate(quotes.renewal_date)}.
          </p>
        )}
      </CardHeader>
      <CardContent className="space-y-6">
        {live.length > 0 && (
          <ul className="divide-y divide-border rounded-xl border border-border">
            {live.map((a) => (
              <li key={a.product_code} className="flex flex-wrap items-center justify-between gap-3 p-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold">{a.plan_name}</p>
                  <p className="text-xs text-muted-foreground">{addOnPriceLabel(a)}</p>
                  <p className="text-xs text-muted-foreground">{addOnRenewalNote(a)}</p>
                </div>
                {canRemoveAddOn(a) && (
                  <Button size="sm" variant="outline" onClick={() => setRemoving(a)}>Remove</Button>
                )}
              </li>
            ))}
          </ul>
        )}

        <div className="space-y-3">
          <div className="space-y-1">
            <label htmlFor="tenant-take-plan" className="text-xs text-muted-foreground">Add a plan or change the main plan</label>
            <select
              id="tenant-take-plan"
              value={plan ? planCode : ''}
              onChange={(e) => setPlanCode(e.target.value)}
              disabled={!open.length}
              className="flex h-9 w-full rounded-lg border border-input bg-transparent px-3 text-sm sm:max-w-md"
            >
              <option value="">
                {isLoading ? 'Loading the plans...' : isError ? 'The plans could not be loaded' : open.length ? 'Select a plan...' : 'No plan can be taken now'}
              </option>
              {groups.map((g) => (
                <optgroup key={g} label={groupLabel(g)}>
                  {open.filter((p) => planGroup(p.planCode) === g).map((p) => (
                    <option key={p.planCode} value={p.planCode}>{p.name}</option>
                  ))}
                </optgroup>
              ))}
            </select>
            <p className="text-xs text-muted-foreground">Plans sold at an agreed price are set up with a quotation and are not in this list.</p>
          </div>

          {quote && quotes && (
            <div className="space-y-3 rounded-xl border border-border bg-muted/30 p-4 text-sm sm:max-w-xl">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">What the business sees</p>
              <p>{note} {quote.reason === 'resume' ? '' : includedNote(quote)}</p>
              <QuoteBill rows={quoteRows(quote, quotes, { due: billNow || !canBillNow })} />
              {canBillNow && (
                <label className="flex items-start gap-3">
                  <input type="checkbox" checked={billNow} onChange={(e) => setBillNow(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-primary" />
                  <span>
                    Bill the days to {fmtDate(quotes.renewal_date)} now.
                    <span className="block text-xs text-muted-foreground">
                      Off, those days are free. The next period is always billed{quotes.renewal_invoice_out ? ', on its own invoice, because the renewal invoice is already out' : ''}.
                    </span>
                  </span>
                </label>
              )}
              <Button size="sm" className="h-9" disabled={takePlan.isPending} onClick={() => setConfirming(true)}>
                {takePlan.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Set this plan'}
              </Button>
            </div>
          )}
        </div>
      </CardContent>

      <ConfirmDialog
        open={confirming && !!plan}
        variant="warning"
        title={`Set ${plan?.name ?? 'this plan'} for this business?`}
        description={note}
        confirmLabel="Set this plan"
        pending={takePlan.isPending}
        onCancel={() => setConfirming(false)}
        onConfirm={take}
      />
      <ConfirmDialog
        open={!!removing}
        title={`Remove ${removing?.plan_name ?? 'this add-on'}?`}
        description={`It stays on until ${fmtDate(quotes?.renewal_date)} and is not on the bill after that.`}
        confirmLabel="Remove"
        pending={removeAddOn.isPending}
        onCancel={() => setRemoving(null)}
        onConfirm={() => removing && removeAddOn.mutate({ tenantId, productCode: removing.product_code }, { onSettled: () => setRemoving(null) })}
      />
    </Card>
  );
}
