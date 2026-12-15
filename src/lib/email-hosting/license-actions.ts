import type { EmailBillingCycle, EmailLicense, EmailPlan } from '@/lib/api/email-hosting'

// Which actions a mailbox licence row offers, following subscriptions-api's licence lifecycle rules
// (internal/modules/subscriptions/email_license_lifecycle.go).

export type PaymentIntent = { intentId: string; initiateUrl: string; amount: number }

export function isLicenseEnded(l: EmailLicense) {
  return l.status === 'EXPIRED' || l.status === 'DELETED'
}

/** Auto-renew is on unless the seat's metadata says auto_renew=false. */
export function autoRenewOn(l: EmailLicense) {
  return l.metadata?.auto_renew !== false
}

/** A seat is billed monthly unless it was bought yearly. */
export function licenseCycle(l: EmailLicense): EmailBillingCycle {
  return l.metadata?.billing_cycle === 'yearly' ? 'yearly' : 'monthly'
}

type PlanPrices = Pick<EmailPlan, 'price_per_user_monthly' | 'price_per_user_yearly'>

/** Price of one seat for one cycle; a plan with no yearly price costs twelve months (as the API bills). */
export function planPrice(p: PlanPrices, cycle: EmailBillingCycle): number {
  if (cycle === 'monthly') return p.price_per_user_monthly
  const yearly = p.price_per_user_yearly ?? 0
  return yearly > 0 ? yearly : p.price_per_user_monthly * 12
}

/** Whole percent saved by paying yearly, 0 when there is no yearly price or no saving. */
export function yearlySavingPercent(p: PlanPrices): number {
  const year = p.price_per_user_monthly * 12
  const yearly = p.price_per_user_yearly ?? 0
  if (year <= 0 || yearly <= 0) return 0
  return Math.max(0, Math.floor((1 - yearly / year) * 100 + 1e-9))
}

function sameInstant(a: unknown, b: unknown) {
  if (typeof a !== 'string' || typeof b !== 'string') return false
  const ta = Date.parse(a)
  return !Number.isNaN(ta) && ta === Date.parse(b)
}

/**
 * The open renewal pay link of a seat: billed by pay link for its current paid-through date and not
 * paid yet (paying moves expires_at on). Null when there is nothing to pay or the link is unknown.
 */
export function openRenewalPayment(l: EmailLicense): PaymentIntent | null {
  const m = l.metadata ?? {}
  if (m.renewal_collection !== 'pay_link' || !sameInstant(m.renewal_billed_for, l.expires_at)) return null
  const intentId = typeof m.renewal_intent_id === 'string' ? m.renewal_intent_id : ''
  const initiateUrl = typeof m.renewal_pay_url === 'string' ? m.renewal_pay_url : ''
  if (!intentId || !initiateUrl) return null
  return { intentId, initiateUrl, amount: typeof m.renewal_amount === 'number' ? m.renewal_amount : 0 }
}

export function isBillingSuspended(l: EmailLicense) {
  return l.status === 'SUSPENDED' && l.suspend_reason === 'billing'
}

/**
 * Who may lift a suspension: a tenant admin lifts a manual one, the platform owner also an abuse
 * one. A billing suspension lifts only when the renewal is paid.
 */
export function canUnsuspend(l: EmailLicense, isPlatformOwner: boolean) {
  if (l.status !== 'SUSPENDED') return false
  const reason = l.suspend_reason ?? ''
  if (reason === 'billing') return false
  return reason === '' || reason === 'manual' || isPlatformOwner
}
