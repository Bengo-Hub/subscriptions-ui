import { cn } from '@/lib/utils';
import type { QuoteRow } from '@/lib/billing/plan-quotes';

/** The bill a plan change leads to: each plan on it, the monthly total and what is due now. */
export function QuoteBill({ rows, className }: { rows: QuoteRow[]; className?: string }) {
  return (
    <div className={className}>
      <dl className="space-y-1.5 rounded-xl border border-border p-3 text-sm">
        {rows.map((r) => (
          <div key={r.label} className="flex justify-between gap-3">
            <dt className="text-muted-foreground">{r.label}</dt>
            <dd className={cn('text-right tabular-nums text-foreground', r.strong ? 'font-bold' : 'font-medium')}>{r.value}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-1.5 text-xs text-muted-foreground">Amounts are before VAT.</p>
    </div>
  );
}
