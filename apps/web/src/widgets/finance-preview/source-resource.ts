import {
  type FinanceSource,
  type FinanceSourceCreate,
  financeSourceDetailSchema,
  type FinanceSourceEdit,
  financeSourceSchema,
  financeSourcesSchema,
} from '@amcore/shared'
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { apiClient } from '@/shared/api'
import {
  captureQuerySession,
  isCurrentQuerySession,
  type QueryOwner,
} from '@/shared/api/query-session'

import { financeKey, sessionHeaders } from './journal-api'

const path = '/finance/sources'
export function useSources(owner: QueryOwner, query: string, archived = false) {
  return useInfiniteQuery({
    queryKey: [...financeKey(owner), 'sources', query, archived],
    initialPageParam: undefined as string | undefined,
    queryFn: async ({ signal, pageParam }) => {
      const params = new URLSearchParams()
      if (query) params.set('query', query)
      if (archived) params.set('archived', 'true')
      if (pageParam) params.set('after', pageParam)
      return financeSourcesSchema.parse(
        await apiClient.get(path + '?' + params, { headers: sessionHeaders(owner), signal })
      )
    },
    getNextPageParam: (page) => page.next,
  })
}
export function useSourceDetail(owner: QueryOwner, id?: string) {
  return useQuery({
    enabled: Boolean(id),
    queryKey: [...financeKey(owner), 'source-detail', id],
    gcTime: 0,
    queryFn: async ({ signal }) =>
      financeSourceDetailSchema.parse(
        await apiClient.get(path + '/' + id, { headers: sessionHeaders(owner), signal })
      ),
  })
}
type Command =
  { id: string; data: FinanceSourceEdit } | { id?: undefined; data: FinanceSourceCreate }
export function useSaveSource(owner: QueryOwner, saved?: (row: FinanceSource) => void) {
  const client = useQueryClient()
  return useMutation({
    gcTime: 0,
    networkMode: 'always',
    mutationFn: async ({ id, data }: Command) => {
      const options = { headers: sessionHeaders(owner) }
      return financeSourceSchema.parse(
        id
          ? await apiClient.patch(path + '/' + id, data, options)
          : await apiClient.post(path, data, options)
      )
    },
    onMutate: () => captureQuerySession(client),
    onSuccess: async (row, { data }, session) => {
      if (!isCurrentQuerySession(client, session)) return
      if ('expectedName' in data && data.name !== data.expectedName) {
        void client.invalidateQueries({ queryKey: [...financeKey(owner), 'operations'] })
      }
      await client.invalidateQueries({ queryKey: [...financeKey(owner), 'sources'] })
      if (isCurrentQuerySession(client, session)) saved?.(row)
    },
  })
}
