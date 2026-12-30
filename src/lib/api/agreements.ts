import { apiClient } from './client'
import type {
  AcceptAgreementInput,
  AcceptedAgreement,
  AgreementCheckout,
  AgreementCompany,
  AgreementProvider,
  AgreementState,
  AgreementView,
  Paged,
  TermsSettings,
} from '@/types/agreement'

const OWN = '/api/v1/subscription/agreement'
const ADMIN = '/api/v1/admin/agreements'

const checkoutParams = (c?: AgreementCheckout) =>
  c ? { plan_code: c.planCode, billing_cycle: c.billingCycle } : undefined

export const getAgreementState = () =>
  apiClient.get<AgreementState & { can_accept: boolean }>(`${OWN}/state`)

/** The accepted agreement, else the one to accept. With a checkout, the agreement of the plan about to be bought. */
export const getAgreement = (checkout?: AgreementCheckout) =>
  apiClient.get<AgreementView>(OWN, checkoutParams(checkout))

export const getAgreementPdf = (checkout?: AgreementCheckout) =>
  apiClient.getBlob(`${OWN}/pdf`, 'plan-agreement.pdf', checkoutParams(checkout))

export const acceptAgreement = (body: AcceptAgreementInput) =>
  apiClient.post<{ id: string; accepted_at: string }>(`${OWN}/accept`, body)

export const listAcceptedAgreements = (page: number, limit: number) =>
  apiClient.get<Paged<AcceptedAgreement>>('/api/v1/subscription/agreements', { page, limit })

export const getAcceptedAgreementPdf = (id: string) =>
  apiClient.getBlob(`/api/v1/subscription/agreements/${id}/pdf`, 'plan-agreement.pdf')

// Platform owner

export interface AgreementFilters {
  status?: 'waiting' | 'accepted'
  search?: string
  page: number
  limit: number
}

export const listAgreementCompanies = (filters: AgreementFilters, signal?: AbortSignal) =>
  apiClient.get<Paged<AgreementCompany>>(ADMIN, filters, { signal })

export const getCompanyAgreementPdf = (tenantId: string) =>
  apiClient.getBlob(`/api/v1/admin/tenants/${tenantId}/agreement/pdf`, 'plan-agreement.pdf')

export const adminGetAcceptedAgreementPdf = (id: string) =>
  apiClient.getBlob(`${ADMIN}/${id}/pdf`, 'plan-agreement.pdf')

export const sendAgreementCopies = (id: string) =>
  apiClient.post<{ sent: boolean }>(`${ADMIN}/${id}/send`)

export const getGeneralTerms = () => apiClient.get<TermsSettings>(`${ADMIN}/terms`)
export const publishGeneralTerms = (content: string) => apiClient.put<TermsSettings>(`${ADMIN}/terms`, { content })
export const resetGeneralTerms = () => apiClient.delete<TermsSettings>(`${ADMIN}/terms`)

export const getAgreementProvider = () => apiClient.get<AgreementProvider>(`${ADMIN}/provider`)
export const saveAgreementProvider = (body: AgreementProvider) =>
  apiClient.put<AgreementProvider>(`${ADMIN}/provider`, body)
