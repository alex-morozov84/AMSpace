import {
  type FinanceCatalogChoice,
  financeCatalogChoiceSchema,
  financeCatalogRecentSchema,
} from '@amcore/shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { apiClient } from '@/shared/api'
import {
  captureQuerySession,
  isCurrentQuerySession,
  type QueryOwner,
} from '@/shared/api/query-session'

import { financeKey, sessionHeaders } from './journal-api'

import 'client-only'

export function useFinanceCatalog(owner: QueryOwner, enabled: boolean) {
  const client = useQueryClient()
  const key = [...financeKey(owner), 'catalog-management'] as const
  const recent = useQuery({
    enabled,
    queryKey: [...key, 'recent'],
    queryFn: async ({ signal }) =>
      financeCatalogRecentSchema.parse(
        await apiClient.get('/finance/catalog/recent', { signal, headers: sessionHeaders(owner) })
      ),
  })
  const save = useMutation({
    mutationFn: async (choice: FinanceCatalogChoice) =>
      financeCatalogChoiceSchema.parse(
        await apiClient.put('/finance/catalog/favorite', choice, { headers: sessionHeaders(owner) })
      ),
    onMutate: () => captureQuerySession(client),
    onSuccess: (_choice, _input, captured) => {
      if (isCurrentQuerySession(client, captured)) void client.invalidateQueries({ queryKey: key })
    },
  })
  return {
    recent: recent.data,
    error: recent.error ?? save.error,
    toggleFavorite: (
      group: FinanceCatalogChoice['group'],
      value: string,
      category?: string,
      favorite = true
    ) => {
      if (!save.isPending) save.mutate({ group, value, category, favorite })
    },
  }
}
