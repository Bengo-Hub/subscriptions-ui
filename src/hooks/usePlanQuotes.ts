'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { getPlanQuotes, getTenantPlanQuotes, removeTenantAddOn, takePlanForTenant } from '@/lib/api/plan-quotes'
import { apiErrorMessage } from '@/hooks/useSubscription'
import { useTenantFilterStore } from '@/store/tenant-filter'

/**
 * What each plan would do to this business's subscription and bill. The key sits under
 * 'current-subscription', so whatever refreshes the plan refreshes the prices too.
 */
export function usePlanQuotes(enabled = true) {
  const tenantKey = useTenantFilterStore((s) => s.selectedTenant?.id ?? null)
  return useQuery({
    queryKey: ['current-subscription', tenantKey, 'plan-quotes'],
    queryFn: getPlanQuotes,
    enabled,
    staleTime: 60_000,
    retry: 1,
  })
}

// Platform owner, for one business. The keys sit under its 'admin-tenant-detail'.

export function useTenantPlanQuotes(tenantId: string) {
  return useQuery({
    queryKey: ['admin-tenant-detail', tenantId, 'plan-quotes'],
    queryFn: () => getTenantPlanQuotes(tenantId),
    enabled: !!tenantId,
    staleTime: 30_000,
  })
}

function useRefreshTenant() {
  const qc = useQueryClient()
  return () => {
    qc.invalidateQueries({ queryKey: ['admin-tenant-detail'] })
    qc.invalidateQueries({ queryKey: ['admin-tenant-upgrade-trial'] })
    qc.invalidateQueries({ queryKey: ['admin-subscriptions'] })
  }
}

export function useTakePlanForTenant() {
  const refresh = useRefreshTenant()
  return useMutation({
    mutationFn: ({ tenantId, planCode, billNow }: { tenantId: string; planCode: string; billNow: boolean }) =>
      takePlanForTenant(tenantId, planCode, billNow),
    onSuccess: refresh,
    onError: (e) => {
      refresh()
      toast.error(apiErrorMessage(e, 'The plan was not changed. Please try again.'))
    },
  })
}

export function useRemoveTenantAddOn() {
  const refresh = useRefreshTenant()
  return useMutation({
    mutationFn: ({ tenantId, productCode }: { tenantId: string; productCode: string }) => removeTenantAddOn(tenantId, productCode),
    onSuccess: () => {
      refresh()
      toast.success('The add-on stays on until the renewal, then it ends.')
    },
    onError: (e) => toast.error(apiErrorMessage(e, 'The add-on was not removed. Please try again.')),
  })
}
