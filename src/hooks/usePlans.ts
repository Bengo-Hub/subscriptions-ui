'use client'

import { useMemo } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { listFeatureCatalog } from '@/lib/api/feature-catalog'
import { adminCreatePlan, adminDeletePlan, adminUpdatePlan, getPlan, listPlans } from '@/lib/api/plans'
import type { PlanCreateRequest, PlanUpdateRequest } from '@/types/plan'
import { apiClient } from '@/lib/api/client'
import { EMPTY_CATALOG_MAPS, buildCatalogMaps, type Plan as CatalogPlan } from '@/lib/plans/catalog'

export function usePlans(params?: { serviceTag?: string }) {
  return useQuery({
    queryKey: ['plans', params],
    queryFn: () => listPlans(params),
    staleTime: 60_000,
  })
}

/**
 * Every plan (public and hidden), as the plan picker and the platform plan editor need them.
 * GET /plans returns { data, total, hasMore } and caps limit at 100 (shared pagination MaxLimit),
 * so a larger limit silently returned only the first 100; this reads every page.
 */
export function useAllPlans() {
  return useQuery({
    queryKey: ['plans', 'all'],
    queryFn: async () => {
      const all: CatalogPlan[] = []
      for (let page = 1; page <= 20; page++) {
        const r = await apiClient.get<{ data: CatalogPlan[]; total: number; hasMore?: boolean }>('/api/v1/plans', { limit: 100, page })
        all.push(...(r?.data ?? []))
        if (!r?.hasMore || !r.data?.length) break
      }
      return all
    },
    staleTime: 5 * 60_000,
  })
}

/** Names, units and categories of every feature and limit code (GET /features/catalog). */
export function useFeatureCatalog() {
  return useQuery({
    queryKey: ['feature-catalog'],
    queryFn: () => listFeatureCatalog().then((r) => r.features ?? []),
    staleTime: 5 * 60_000,
  })
}

/** The feature catalog as lookup maps; empty until it has loaded. */
export function useCatalogMaps() {
  const { data } = useFeatureCatalog()
  return useMemo(() => (data?.length ? buildCatalogMaps(data) : EMPTY_CATALOG_MAPS), [data])
}

export function usePlan(id: string) {
  return useQuery({
    queryKey: ['plan', id],
    queryFn: () => getPlan(id),
    enabled: !!id,
    staleTime: 60_000,
  })
}

export function useAdminCreatePlan() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (req: PlanCreateRequest) => adminCreatePlan(req),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['plans'] })
      toast.success('Plan created')
    },
    onError: (e: any) => toast.error(e?.response?.data?.error ?? e.message),
  })
}

export function useAdminUpdatePlan() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, req }: { id: string; req: PlanUpdateRequest }) => adminUpdatePlan(id, req),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['plans'] })
      toast.success('Plan updated')
    },
    onError: (e: any) => toast.error(e?.response?.data?.error ?? e.message),
  })
}

export function useAdminDeletePlan() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => adminDeletePlan(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['plans'] })
      toast.success('Plan deleted')
    },
    onError: (e: any) => toast.error(e?.response?.data?.error ?? e.message),
  })
}
