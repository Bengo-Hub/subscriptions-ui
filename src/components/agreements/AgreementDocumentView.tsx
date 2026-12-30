'use client';

import { ReactNode, useMemo } from 'react';
import { termsBlocks } from '@/lib/agreements/agreement';
import { cn } from '@/lib/utils';
import type { AgreementDocument, AgreementParty, AgreementRow } from '@/types/agreement';

/**
 * The plan agreement to read on screen. It prints the same texts, in the same order, as the PDF:
 * who, the plan, what it costs, what is included, the limits and the general terms.
 */
export function AgreementDocumentView({ doc, className }: { doc: AgreementDocument; className?: string }) {
  const terms = useMemo(() => termsBlocks(doc.terms), [doc.terms]);
  return (
    <article className={cn('space-y-8 text-sm leading-relaxed text-foreground', className)}>
      <div className="grid gap-6 sm:grid-cols-2">
        <Party label="Provider" party={doc.provider} />
        <Party label="Customer" party={doc.customer} />
      </div>

      <Part title="Your plan">
        <Rows rows={doc.plan} />
      </Part>

      {doc.charges.length > 0 && (
        <Part title="What you pay">
          <ul className="divide-y divide-border rounded-xl border border-border">
            {doc.charges.map((c, i) => (
              <li key={`${c.item}-${i}`} className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 px-4 py-3">
                <span className="min-w-0 flex-1 basis-52">
                  <span className="block font-medium">{c.item}</span>
                  <span className="block text-xs text-muted-foreground">{c.when}</span>
                </span>
                <span className="font-semibold tabular-nums">{c.amount}</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-muted-foreground">Amounts are before VAT.</p>
        </Part>
      )}

      {doc.notes.length > 0 && (
        <div className="space-y-2 text-muted-foreground">
          {doc.notes.map((n) => (
            <p key={n}>{n}</p>
          ))}
        </div>
      )}

      {doc.included.length > 0 && (
        <Part title="Included features">
          <div className="space-y-3">
            {doc.included.map((g) => (
              <p key={g.name}>
                <span className="font-semibold">{g.name}: </span>
                <span className="text-muted-foreground">{g.items.join(', ')}.</span>
              </p>
            ))}
          </div>
        </Part>
      )}

      {doc.limits.length > 0 && (
        <Part title="Limits">
          <Rows rows={doc.limits} />
        </Part>
      )}

      <section className="space-y-3 border-t border-border pt-6">
        {terms.map((b, i) =>
          b.kind === 'title' ? (
            <h2 key={i} className="text-lg font-bold">{b.text}</h2>
          ) : b.kind === 'heading' ? (
            <h3 key={i} className="pt-3 font-bold">{b.text}</h3>
          ) : (
            <p key={i} className="max-w-prose whitespace-pre-line text-muted-foreground">{b.text}</p>
          ),
        )}
      </section>
    </article>
  );
}

function Party({ label, party }: { label: string; party: AgreementParty }) {
  return (
    <div className="min-w-0">
      <p className="text-xs font-semibold text-muted-foreground">{label}</p>
      <p className="mt-1 font-bold">{party.name}</p>
      {(party.lines ?? []).map((l) => (
        <p key={l} className="break-words text-muted-foreground">{l}</p>
      ))}
    </div>
  );
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="mb-3 text-base font-bold">{title}</h2>
      {children}
    </section>
  );
}

function Rows({ rows }: { rows: AgreementRow[] }) {
  return (
    <dl className="divide-y divide-border rounded-xl border border-border">
      {rows.map((r) => (
        <div key={r.label} className="grid gap-1 px-4 py-2.5 sm:grid-cols-3 sm:gap-4">
          <dt className="text-muted-foreground">{r.label}</dt>
          <dd className="font-medium sm:col-span-2">{r.value}</dd>
        </div>
      ))}
    </dl>
  );
}
