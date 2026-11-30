import {
  type FinanceCatalog,
  type FinanceCatalogChoice,
  financeCatalogChoiceSchema,
  financeCatalogSchema,
} from '@amcore/shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { apiClient } from '@/shared/api'
import {
  captureQuerySession,
  isCurrentQuerySession,
  type QueryOwner,
} from '@/shared/api/query-session'

import type { Catalogs } from './editor'
import { financeKey, sessionHeaders } from './journal-api'

import 'client-only'

function groups(items: FinanceCatalogChoice[]): Catalogs {
  const values: Catalogs = { expense: [], income: [], merchant: [] }
  for (const { group, value } of items) values[group].push(value)
  return values
}

export function useFinanceCatalog(owner: QueryOwner) {
  const client = useQueryClient()
  const key = [...financeKey(owner), 'catalog'] as const
  const data = useQuery({
    queryKey: key,
    queryFn: async ({ signal }) =>
      financeCatalogSchema.parse(
        await apiClient.get('/finance/catalog', { signal, headers: sessionHeaders(owner) })
      ),
    retry: false,
  })
  const save = useMutation({
    mutationFn: async (choice: FinanceCatalogChoice) =>
      financeCatalogChoiceSchema.parse(
        await apiClient.put('/finance/catalog/favorite', choice, { headers: sessionHeaders(owner) })
      ),
    onMutate: () => captureQuerySession(client),
    onSuccess: (choice, _input, captured) => {
      if (!isCurrentQuerySession(client, captured)) return
      client.setQueryData<FinanceCatalog>(key, (previous) => ({
        items: [
          ...(previous?.items.filter(
            (item) => item.group !== choice.group || item.value !== choice.value
          ) ?? []),
          choice,
        ],
      }))
      void client.invalidateQueries({ queryKey: key })
    },
  })
  const items = data.data?.items ?? []
  const catalogs = groups(items)
  const favorites = groups(items.filter(({ favorite }) => favorite))
  return {
    catalogs,
    favorites,
    error: data.error ?? save.error,
    toggleFavorite: (group: FinanceCatalogChoice['group'], value: string) => {
      if (!save.isPending)
        save.mutate({ group, value, favorite: !favorites[group].includes(value) })
    },
  }
}
