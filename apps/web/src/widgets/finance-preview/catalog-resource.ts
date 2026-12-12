import {
  type FinanceCatalogSearch,
  financeCatalogSearchPageSchema,
  financeCategoryGroupsSchema,
} from '@amcore/shared'
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { apiClient } from '@/shared/api'
import {
  captureQuerySession,
  isCurrentQuerySession,
  type QueryOwner,
} from '@/shared/api/query-session'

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

export function useCatalogGroups(owner: QueryOwner | undefined, kind: 'expense' | 'income') {
  return useQuery({
    enabled: Boolean(owner),
    queryKey: [...catalogKey(owner), 'groups', kind],
    queryFn: async ({ signal }) => {
      if (!owner) throw new Error('Missing finance session')
      return financeCategoryGroupsSchema.parse(
        await apiClient.get(path + '/groups?kind=' + kind, {
          signal,
          headers: sessionHeaders(owner),
        })
      ).items
    },
  })
}

export function useCatalogFavorite(owner: QueryOwner | undefined) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async (change: { id: string; favorite: boolean }) => {
      if (!owner) throw new Error('Missing finance session')
      await apiClient.patch(path + '/entries', change, { headers: sessionHeaders(owner) })
    },
    onMutate: () => captureQuerySession(client),
    onSuccess: async (_, __, session) => {
      if (isCurrentQuerySession(client, session)) {
        await client.invalidateQueries({ queryKey: catalogKey(owner) })
      }
    },
  })
}
