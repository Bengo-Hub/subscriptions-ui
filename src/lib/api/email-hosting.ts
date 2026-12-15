import { apiClient } from './client'

// Mirrors addons.ts's pattern exactly — tenant self-service email-hosting
// license/domain management (plan Part 3), calling subscriptions-api's
// /api/v1/email/* endpoints directly (tenant-JWT-scoped, resolved server-side
// from the apiClient's Authorization header, same as every other tenant call
// in this app).

export interface EmailPlan {
  id: string
  code: string
  name: string
  description: string
  price_per_user_monthly: number
  /** Missing when the plan is not sold yearly. */
  price_per_user_yearly?: number | null
  storage_per_user_gb: number
  max_aliases: number
  max_email_size_mb: number
  features_json: Record<string, unknown>
  is_active: boolean
  is_public: boolean
  sort_order: number
}

export type EmailLicenseStatus = 'AVAILABLE' | 'ASSIGNED' | 'SUSPENDED' | 'EXPIRED' | 'DELETED'

export interface EmailLicense {
  id: string
  tenant_subscription_id: string
  product_subscription_id: string
  email_plan_id: string
  assigned_to_email?: string | null
  status: EmailLicenseStatus
  suspend_reason?: string | null
  storage_quota_gb: number
  /** Paid-through date; the next month or year is billed a few days before it. */
  expires_at?: string | null
  /**
   * Lifecycle state from subscriptions-api: billing_cycle (yearly; absent means monthly), auto_renew (false stops renewal billing),
   * renewal_billed_for (the expires_at last billed), renewal_collection (saved_card | pay_link),
   * renewal_intent_id, renewal_pay_url and renewal_amount (the open renewal payment).
   */
  metadata?: Record<string, unknown> | null
  edges?: { email_plan?: EmailPlan }
}

export type EmailDomainStatus = 'PENDING_DNS' | 'VERIFIED' | 'FAILED'

export interface EmailDomain {
  id: string
  domain: string
  status: EmailDomainStatus
  dkim_selector?: string | null
  verified_at?: string | null
  last_checked_at?: string | null
  failure_reason?: string | null
  metadata?: { dns_zone_file?: string }
}

export const listEmailPlans = () => apiClient.get<EmailPlan[]>('/api/v1/email/plans')

export const listEmailLicenses = () => apiClient.get<EmailLicense[]>('/api/v1/email/licenses')

export type EmailBillingCycle = 'monthly' | 'yearly'

export const purchaseEmailLicenses = (planCode: string, quantity: number, billingCycle: EmailBillingCycle, returnUrl?: string) =>
  apiClient.post<{ status: string; plan_code: string; quantity: number; billing_cycle?: EmailBillingCycle; intent?: Record<string, any> }>(
    '/api/v1/email/licenses/purchase',
    { plan_code: planCode, quantity, billing_cycle: billingCycle, return_url: returnUrl },
  )

export const assignEmailLicense = (licenseId: string, email: string, notifyEmail?: string) =>
  apiClient.put<EmailLicense>(`/api/v1/email/licenses/${licenseId}/assign`, { email, notify_email: notifyEmail })

export const unassignEmailLicense = (licenseId: string) =>
  apiClient.put<EmailLicense>(`/api/v1/email/licenses/${licenseId}/unassign`, {})

/** A dearer plan answers payment_required with the prorated amount; the plan changes once it is paid. */
export interface EmailUpgradePaymentRequired {
  status: 'payment_required'
  plan_code: string
  amount: number
  currency: string
  intent?: Record<string, any>
}

export const upgradeEmailLicense = (licenseId: string, planCode: string, returnUrl?: string) =>
  apiClient.put<EmailLicense | EmailUpgradePaymentRequired>(`/api/v1/email/licenses/${licenseId}/upgrade`, {
    plan_code: planCode,
    return_url: returnUrl,
  })

/** What a plan change would cost now (same rule the upgrade charges); nothing is created. */
export interface EmailUpgradeQuote {
  from_plan_code: string
  to_plan_code: string
  amount: number
  currency: string
  next_period_billed: boolean
  /** The seat's own cycle, which a plan change keeps. */
  billing_cycle: EmailBillingCycle
  /** What the seat costs per cycle on the new plan. */
  renewal_price: number
}

export const quoteEmailLicenseUpgrade = (licenseId: string, planCode: string) =>
  apiClient.get<EmailUpgradeQuote>(
    `/api/v1/email/licenses/${licenseId}/upgrade-quote?plan_code=${encodeURIComponent(planCode)}`,
  )

export const setEmailLicenseAutoRenew = (licenseId: string, autoRenew: boolean) =>
  apiClient.put<EmailLicense>(`/api/v1/email/licenses/${licenseId}/auto-renew`, { auto_renew: autoRenew })

export const unsuspendEmailLicense = (licenseId: string) =>
  apiClient.put<EmailLicense>(`/api/v1/email/licenses/${licenseId}/unsuspend`, {})

export const suspendEmailLicense = (licenseId: string, reason?: string) =>
  apiClient.put<EmailLicense>(`/api/v1/email/licenses/${licenseId}/suspend`, { reason })

export interface MailboxUsage {
  email: string
  used_bytes: number
  allocated_bytes: number
}

export const getEmailUsageSummary = () => apiClient.get<MailboxUsage[]>('/api/v1/email/usage-summary')

export const listEmailDomains = () => apiClient.get<EmailDomain[]>('/api/v1/email/domains')

export const createEmailDomain = (domain: string) =>
  apiClient.post<EmailDomain>('/api/v1/email/domains', { domain })

export const verifyEmailDomain = (domainId: string) =>
  apiClient.post<EmailDomain>(`/api/v1/email/domains/${domainId}/verify`, {})
