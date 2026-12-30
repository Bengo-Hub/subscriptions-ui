'use client'

import { useState } from 'react'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import {
  acceptAgreement,
  getAgreement,
  getAgreementProvider,
  getAgreementState,
  getGeneralTerms,
  listAcceptedAgreements,
  listAgreementCompanies,
  publishGeneralTerms,
  resetGeneralTerms,
  saveAgreementProvider,
  sendAgreementCopies,
  type AgreementFilters,
} from '@/lib/api/agreements'
import { apiErrorMessage } from '@/hooks/useSubscription'
import { isFullName, isJobTitle } from '@/lib/agreements/agreement'
import { useAuthStore } from '@/store/auth'
import { useTenantFilterStore } from '@/store/tenant-filter'
import type { AgreementCheckout } from '@/types/agreement'

/** The first part of every query key about agreements, so one call refreshes them all. */
export const AGREEMENT_KEY = 'plan-agreement'

function useTenantKey() {
  return useTenantFilterStore((s) => s.selectedTenant)?.id ?? null
}

/** Whether the company has to accept. Any user of the company may ask; the signer's name is for admins only. */
export function useAgreementState(enabled = true) {
  const tenantKey = useTenantKey()
  return useQuery({
    queryKey: [AGREEMENT_KEY, 'state', tenantKey],
    queryFn: getAgreementState,
    staleTime: 60_000,
    enabled,
    retry: 1,
  })
}

export function useAgreement(checkout?: AgreementCheckout, enabled = true) {
  const tenantKey = useTenantKey()
  return useQuery({
    queryKey: [AGREEMENT_KEY, 'view', tenantKey, checkout?.planCode ?? null, checkout?.billingCycle ?? null],
    queryFn: () => getAgreement(checkout),
    enabled,
    // "Not an admin" and "no plan" do not change by asking again.
    retry: (count, e: any) => count < 2 && !(e?.response?.status >= 400 && e?.response?.status < 500),
  })
}

export function useAcceptedAgreements(page: number, limit: number, enabled = true) {
  const tenantKey = useTenantKey()
  return useQuery({
    queryKey: [AGREEMENT_KEY, 'accepted', tenantKey, page, limit],
    queryFn: () => listAcceptedAgreements(page, limit),
    enabled,
    placeholderData: keepPreviousData,
  })
}

/**
 * Reading and signing one agreement, for the agreement page and the checkout alike. `sign` answers
 * true once the agreement on screen is accepted, also when that was done before.
 */
export function useAgreementSigning(checkout?: AgreementCheckout, enabled = true) {
  const qc = useQueryClient()
  const isPlatformOwner = useAuthStore((s) => !!s.user?.is_platform_owner)
  const view = useAgreement(checkout, enabled)
  const [name, setName] = useState('')
  const [title, setTitle] = useState('')
  // The tick belongs to the text it was given for: a changed agreement needs a new one.
  const [tickedFor, setTickedFor] = useState('')

  const sha = view.data?.document_sha256 ?? ''
  const reason = (view.error as any)?.response?.data?.reason as string | undefined
  const signed = !!view.data?.acceptance
  // A platform owner acts without signing: the company accepts in its own dashboard.
  const needed = !signed && !isPlatformOwner && reason !== 'not_needed'
  const authorised = !!sha && tickedFor === sha
  const complete = isFullName(name) && isJobTitle(title) && authorised

  const accept = useMutation({
    mutationFn: () =>
      acceptAgreement({
        plan_code: checkout?.planCode,
        billing_cycle: checkout?.billingCycle,
        document_sha256: sha,
        full_name: name.trim(),
        job_title: title.trim(),
        authorised,
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: [AGREEMENT_KEY] }),
    onError: (e: any) => {
      if (e?.response?.status === 409) void view.refetch()
      toast.error(apiErrorMessage(e, 'The agreement could not be accepted. Please try again.'))
    },
  })

  return {
    view,
    name,
    setName,
    title,
    setTitle,
    authorised,
    setAuthorised: (on: boolean) => setTickedFor(on ? sha : ''),
    signed,
    needed,
    /** Nothing more to fill in: signed, not needed, or the form is complete. */
    ready: !needed || (!!view.data?.can_accept && complete),
    error: needed && view.isError ? apiErrorMessage(view.error, 'The plan agreement could not be loaded. Refresh the page.') : null,
    signing: accept.isPending,
    sign: async () => {
      if (!needed) return true
      try {
        await accept.mutateAsync()
        return true
      } catch {
        return false // the message is already on screen
      }
    },
  }
}

export type AgreementSigning = ReturnType<typeof useAgreementSigning>

// Platform owner

export function useAgreementCompanies(filters: AgreementFilters, enabled = true) {
  return useQuery({
    queryKey: [AGREEMENT_KEY, 'companies', filters],
    // The signal cancels the request when a newer search or filter replaces it.
    queryFn: ({ signal }) => listAgreementCompanies(filters, signal),
    enabled,
    placeholderData: keepPreviousData,
  })
}

export function useSendAgreementCopies() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: sendAgreementCopies,
    onSuccess: () => {
      toast.success('Both copies were sent')
      qc.invalidateQueries({ queryKey: [AGREEMENT_KEY] })
    },
    onError: (e) => toast.error(apiErrorMessage(e, 'The email could not be sent. Try again later.')),
  })
}

export function useGeneralTerms() {
  return useQuery({ queryKey: [AGREEMENT_KEY, 'terms'], queryFn: getGeneralTerms })
}

/** Publishes a new text, or goes back to the default text with null. */
export function useSaveGeneralTerms() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (content: string | null) => (content === null ? resetGeneralTerms() : publishGeneralTerms(content)),
    onSuccess: (t) => {
      toast.success(`General terms version ${t.version} are in force`)
      qc.invalidateQueries({ queryKey: [AGREEMENT_KEY] })
    },
    onError: (e) => toast.error(apiErrorMessage(e, 'The terms could not be saved. Please try again.')),
  })
}

export function useAgreementProvider() {
  return useQuery({ queryKey: [AGREEMENT_KEY, 'provider'], queryFn: getAgreementProvider })
}

export function useSaveAgreementProvider() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: saveAgreementProvider,
    onSuccess: () => {
      toast.success('Details saved')
      qc.invalidateQueries({ queryKey: [AGREEMENT_KEY] })
    },
    onError: (e) => toast.error(apiErrorMessage(e, 'The details could not be saved. Please try again.')),
  })
}
