import { describe, expect, it } from 'vitest'
import type { EmailLicense } from '@/lib/api/email-hosting'
import { autoRenewOn, canUnsuspend, isBillingSuspended, isLicenseEnded, licenseCycle, openRenewalPayment, planPrice, yearlySavingPercent } from './license-actions'

function lic(over: Partial<EmailLicense>): EmailLicense {
  return {
    id: 'l1',
    tenant_subscription_id: 't',
    product_subscription_id: 'p',
    email_plan_id: 'plan',
    status: 'ASSIGNED',
    storage_quota_gb: 5,
    expires_at: '2026-12-04T09:00:00.123Z',
    ...over,
  }
}

const billed = {
  renewal_collection: 'pay_link',
  renewal_billed_for: '2026-12-04T09:00:00.123Z',
  renewal_intent_id: 'i1',
  renewal_pay_url: 'https://books.example/pay',
  renewal_amount: 1300,
}

describe('openRenewalPayment', () => {
  it('offers the pay link of an unpaid renewal', () => {
    expect(openRenewalPayment(lic({ metadata: billed }))).toEqual({
      intentId: 'i1',
      initiateUrl: 'https://books.example/pay',
      amount: 1300,
    })
  })
  it('offers nothing once paid (expires_at moved on), for a saved card, or without a link', () => {
    expect(openRenewalPayment(lic({ metadata: billed, expires_at: '2027-01-04T09:00:00Z' }))).toBeNull()
    expect(openRenewalPayment(lic({ metadata: { ...billed, renewal_collection: 'saved_card' } }))).toBeNull()
    expect(openRenewalPayment(lic({ metadata: { ...billed, renewal_pay_url: undefined } }))).toBeNull()
    expect(openRenewalPayment(lic({}))).toBeNull()
  })
})

describe('canUnsuspend', () => {
  it('lets a tenant admin lift only a manual suspension', () => {
    expect(canUnsuspend(lic({ status: 'SUSPENDED', suspend_reason: 'manual' }), false)).toBe(true)
    expect(canUnsuspend(lic({ status: 'SUSPENDED', suspend_reason: null }), false)).toBe(true)
    expect(canUnsuspend(lic({ status: 'SUSPENDED', suspend_reason: 'complaint_threshold_exceeded' }), false)).toBe(false)
    expect(canUnsuspend(lic({ status: 'SUSPENDED', suspend_reason: 'complaint_threshold_exceeded' }), true)).toBe(true)
  })
  it('never offers it for a billing suspension or an active seat', () => {
    const unpaid = lic({ status: 'SUSPENDED', suspend_reason: 'billing' })
    expect(canUnsuspend(unpaid, true)).toBe(false)
    expect(isBillingSuspended(unpaid)).toBe(true)
    expect(canUnsuspend(lic({}), true)).toBe(false)
  })
})

describe('billing cycle', () => {
  const lite = { price_per_user_monthly: 90, price_per_user_yearly: 864 }
  it('reads a seat as monthly unless it was bought yearly', () => {
    expect(licenseCycle(lic({}))).toBe('monthly')
    expect(licenseCycle(lic({ metadata: { billing_cycle: 'yearly' } }))).toBe('yearly')
  })
  it('prices a cycle the way the API bills it', () => {
    expect(planPrice(lite, 'monthly')).toBe(90)
    expect(planPrice(lite, 'yearly')).toBe(864)
    expect(planPrice({ price_per_user_monthly: 90, price_per_user_yearly: 0 }, 'yearly')).toBe(1080)
  })
  it('works out the yearly saving', () => {
    expect(yearlySavingPercent(lite)).toBe(20)
    expect(yearlySavingPercent({ price_per_user_monthly: 90, price_per_user_yearly: 0 })).toBe(0)
    expect(yearlySavingPercent({ price_per_user_monthly: 90 })).toBe(0)
  })
})

describe('autoRenewOn and isLicenseEnded', () => {
  it('defaults auto-renew on and reads an explicit false', () => {
    expect(autoRenewOn(lic({}))).toBe(true)
    expect(autoRenewOn(lic({ metadata: { auto_renew: false } }))).toBe(false)
  })
  it('treats expired and deleted seats as ended', () => {
    expect(isLicenseEnded(lic({ status: 'EXPIRED' }))).toBe(true)
    expect(isLicenseEnded(lic({ status: 'SUSPENDED' }))).toBe(false)
  })
})
