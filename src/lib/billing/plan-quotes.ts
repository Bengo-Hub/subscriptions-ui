import type { PlanQuote, PlanQuotes } from '@/lib/api/plan-quotes'
import type { CatalogMaps } from '@/lib/plans/catalog'
import { fmtDate, fmtMoney } from './format'

/**
 * Texts and figures for a plan quote (GET /subscription/plan-quotes), kept free of React so they
 * can be unit tested. The API decides what a plan does and what it costs; nothing is worked out here.
 */

export function quoteFor(quotes: PlanQuotes | null | undefined, planCode: string): PlanQuote | undefined {
  return quotes?.quotes?.find((q) => q.plan_code === planCode)
}

/** A change that can be made now: it opens a dialog or a page instead of a dead button. */
export function isOpenQuote(q?: PlanQuote): boolean {
  return q?.action === 'add_on' || q?.action === 'upgrade' || q?.action === 'downgrade'
}

/** What taking the plan does, in words an owner reads before saying yes. */
export function quoteNote(
  q: PlanQuote,
  { planName, currentName, currentCode, currency = 'KES' }: { planName: string; currentName: string; currentCode?: string | null; currency?: string },
): string {
  if (!isOpenQuote(q)) return q.message ?? ''
  if (q.reason === 'resume') return `${planName} was due to end at your renewal. It stays on your plan instead.`
  // On a trial nothing is paid for yet, so a cheaper plan does not wait.
  if (q.action === 'downgrade' && q.starts_at) return `${planName} starts on ${fmtDate(q.starts_at)}. You keep ${currentName} until then.`
  if (q.action === 'add_on') {
    if (q.starts_at) return `${planName} starts on ${fmtDate(q.starts_at)}. You keep what you have now until then.`
    const line = q.lines?.find((l) => l.plan_code === q.plan_code)
    return line && line.price < line.full_price
      ? `It goes on top of ${currentName}. You pay only for what you do not have yet.`
      : `It goes on top of ${currentName} and renews with it.`
  }
  if (q.reason === 'superset') return `${planName} includes everything in ${currentName}, so it replaces it today.`
  if (q.reason === 'anchor') {
    const kept = q.lines?.find((l) => l.plan_code === currentCode && !l.is_main)
    return kept
      ? `${planName} becomes your main plan today. ${currentName} stays on for the tools ${planName} does not have, at ${fmtMoney(kept.price, currency)} a month instead of ${fmtMoney(kept.full_price, currency)}.`
      : `${planName} becomes your main plan today and covers what you use in ${currentName}.`
  }
  return `${planName} replaces ${currentName} today.`
}

export interface QuoteRow {
  label: string
  value: string
  strong?: boolean
}

/** The bill after the change, one row per plan, and with `due` what there is to pay now. */
export function quoteRows(
  q: PlanQuote,
  quotes: Pick<PlanQuotes, 'currency' | 'status' | 'renewal_date' | 'renewal_invoice_out'>,
  { due = true }: { due?: boolean } = {},
): QuoteRow[] {
  const money = (n: number) => fmtMoney(n, quotes.currency)
  const lines = q.lines ?? []
  const rows: QuoteRow[] = []
  if (lines.length > 1) {
    for (const l of lines) {
      rows.push({ label: l.price < l.full_price ? `${l.plan_name} (list price ${money(l.full_price)})` : l.plan_name, value: money(l.price) })
    }
  }
  rows.push({ label: 'Your bill a month', value: money(q.monthly_after), strong: true })
  if (!due) return rows
  if (quotes.status === 'TRIAL') {
    rows.push({ label: 'To pay now', value: `Nothing until your trial ends on ${fmtDate(quotes.renewal_date)}` })
    return rows
  }
  // With the renewal invoice already out the amount can hold part of the next period too.
  rows.push({
    label: q.due_now > 0 && !quotes.renewal_invoice_out ? `To pay now, for the days to ${fmtDate(quotes.renewal_date)}` : 'To pay now',
    value: q.due_now > 0 ? money(q.due_now) : 'Nothing',
    strong: q.due_now > 0,
  })
  if (q.due_at_renewal > 0) {
    rows.push({ label: `Added to your bill of ${fmtDate(quotes.renewal_date)}`, value: money(q.due_at_renewal) })
  }
  return rows
}

/** "12 of its 40 features and limits are already in your plan." Empty when nothing overlaps. */
export function includedNote(q: PlanQuote): string {
  if (!q.included_items || !q.total_items) return ''
  if (q.included_items >= q.total_items) return 'Everything in it is already in your plan.'
  return `${q.included_items} of its ${q.total_items} features and limits are already in your plan.`
}

const limitText = (n: number) => (n === -1 ? 'Unlimited' : n.toLocaleString())

/** What the plan adds to what the business has: new features, then raised limits, by catalog name. */
export function newItemLabels(q: PlanQuote, maps: CatalogMaps): string[] {
  const limits = (q.new_limits ?? [])
    .filter((l) => l.to !== 0 && !maps.limitInfo[l.key]?.isOverage)
    .map((l) => {
      const info = maps.limitInfo[l.key]
      const name = info ? `${info.label}${info.unit ? ` ${info.unit}` : ''}` : l.key.replace(/_/g, ' ')
      return `${limitText(l.to)} ${name}${l.from == null ? '' : ` (now ${limitText(l.from).toLowerCase()})`}`
    })
  const features = (q.new_features ?? []).filter((c) => maps.featureInfo[c] && !maps.internal.has(c)).map((c) => maps.featureInfo[c].label)
  return [...new Set([...features, ...limits])]
}
