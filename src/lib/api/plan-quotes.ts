import { apiClient } from './client'
import type { AddOnResult } from './subscriptions'

export type PlanQuoteAction =
  | 'current'
  | 'added'
  | 'covered'
  | 'contact_sales'
  | 'unavailable'
  | 'upgrade'
  | 'downgrade'
  | 'add_on'

/** One plan on the monthly bill after the change. price is what this business pays a month. */
export interface PlanQuoteLine {
  plan_code: string
  plan_name: string
  full_price: number
  price: number
  is_main: boolean
}

/** A limit the plan raises; from is null when the business has no such limit today, -1 is unlimited. */
export interface PlanQuoteLimit {
  key: string
  from: number | null
  to: number
}

/** What taking one plan would do to the subscription and the bill. Amounts are before VAT. */
export interface PlanQuote {
  plan_code: string
  action: PlanQuoteAction
  /** same_service, superset or anchor for an upgrade, resume for an add-on that was due to end. */
  reason?: string
  message?: string
  monthly_after: number
  lines?: PlanQuoteLine[]
  due_now: number
  /** Billed on an extra invoice, because the renewal invoice is already out. */
  due_at_renewal: number
  /** Set when the change waits for the renewal. */
  starts_at?: string
  included_items: number
  total_items: number
  new_features?: string[]
  new_limits?: PlanQuoteLimit[]
}

export interface PlanQuotes {
  currency: string
  status: string
  plan_code: string
  monthly_now: number
  renewal_date?: string
  renewal_invoice_out: boolean
  quotes: PlanQuote[]
}

/** Every public plan priced for the signed-in business; no quotes without a subscription. */
export const getPlanQuotes = () => apiClient.get<PlanQuotes>('/api/v1/subscription/plan-quotes')

// Platform owner: the same for one business.
const base = (tenantId: string) => `/api/v1/admin/tenants/${tenantId}`

export const getTenantPlanQuotes = (tenantId: string) => apiClient.get<PlanQuotes>(`${base(tenantId)}/plan-quotes`)

/** Takes a plan for a business with the rules its own admin gets. billNow false bills nothing before the renewal. */
export const takePlanForTenant = (tenantId: string, planCode: string, billNow: boolean) =>
  apiClient.post<AddOnResult>(`${base(tenantId)}/plans`, { plan_code: planCode, bill_now: billNow })

/** Ends an add-on of a business at its renewal. */
export const removeTenantAddOn = (tenantId: string, productCode: string) =>
  apiClient.delete<unknown>(`${base(tenantId)}/add-ons/${encodeURIComponent(productCode)}`)
