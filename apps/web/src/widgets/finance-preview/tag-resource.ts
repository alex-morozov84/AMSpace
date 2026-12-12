import { financeTagsSchema } from '@amcore/shared'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'

import { apiClient } from '@/shared/api'
import type { QueryOwner } from '@/shared/api/query-session'

import { financeKey, sessionHeaders } from './journal-api'

function tagKey(owner?: QueryOwner) {
  return owner ? [...financeKey(owner), 'tags'] : ['inactive-tags']
}

async function loadTags(
  owner: QueryOwner | undefined,
  params: URLSearchParams,
  signal: AbortSignal
) {
  if (!owner) throw new Error('Missing finance session')
  return financeTagsSchema.parse(
    await apiClient.get('/finance/tags?' + params, { signal, headers: sessionHeaders(owner) })
  )
}

export function useFinanceTags(owner: QueryOwner, query: string, enabled: boolean) {
  return useInfiniteQuery({
    enabled,
    queryKey: [...tagKey(owner), 'pages', query],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam, signal }) =>
      loadTags(
        owner,
        new URLSearchParams(pageParam ? { query, after: pageParam } : { query }),
        signal
      ),
    getNextPageParam: (last) => last.next,
  })
}

export function useSelectedFinanceTags(owner: QueryOwner | undefined, values?: string[]) {
  const ids = [...(values ?? [])].sort()
  return useQuery({
    enabled: Boolean(owner && ids.length),
    queryKey: [...tagKey(owner), 'selected', ids],
    queryFn: async ({ signal }) =>
      (await loadTags(owner, new URLSearchParams(ids.map((id) => ['id', id])), signal)).items,
  })
}
