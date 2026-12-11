import {
  type FinanceCatalogSearch,
  financeCatalogSearchPageSchema,
  financeCategoryGroupsSchema,
} from '@amcore/shared'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'

import { apiClient } from '@/shared/api'
import type { QueryOwner } from '@/shared/api/query-session'

import { financeKey, sessionHeaders } from './journal-api'

const path = '/finance/catalog'
const catalogKey = (owner: QueryOwner | undefined) =>
  owner ? [...financeKey(owner), 'catalog-management'] : ['inactive-catalog']

export function useCatalogEntries(
  owner: QueryOwner | undefined,
  input: FinanceCatalogSearch,
  enabled = true
) {
  return useInfiniteQuery({
    enabled: Boolean(owner) && enabled,
    queryKey: [...catalogKey(owner), 'entries', input],
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam, signal }) => {
      if (!owner) throw new Error('Missing finance session')
      const params = new URLSearchParams()
      for (const [key, value] of Object.entries(input)) {
        if (value) params.set(key, value)
      }
      if (pageParam) params.set('after', pageParam)
      return financeCatalogSearchPageSchema.parse(
        await apiClient.get(path + '/entries?' + params, { signal, headers: sessionHeaders(owner) })
      )
    },
    getNextPageParam: (last) => last.next,
  })
}

export function useCatalogGroups(owner: QueryOwner | undefined) {
  return useQuery({
    enabled: Boolean(owner),
    queryKey: [...catalogKey(owner), 'groups'],
    queryFn: async ({ signal }) => {
      if (!owner) throw new Error('Missing finance session')
      return financeCategoryGroupsSchema.parse(
        await apiClient.get(path + '/groups', { signal, headers: sessionHeaders(owner) })
      ).items
    },
  })
}
