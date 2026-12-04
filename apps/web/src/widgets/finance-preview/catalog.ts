import {
  type FinanceCatalog,
  type FinanceCatalogChoice,
  financeCatalogChoiceSchema,
  financeCatalogNameKey,
  financeCatalogRenameImpactSchema,
  financeCatalogSchema,
} from '@amcore/shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { apiClient } from '@/shared/api'
import {
  captureQuerySession,
  isCurrentQuerySession,
  type QueryOwner,
} from '@/shared/api/query-session'

import type { CatalogManagement } from './catalog-manager'
import type { Catalogs, CategoryPlaces } from './editor'
import { financeKey, sessionHeaders } from './journal-api'

import 'client-only'

function groups(items: FinanceCatalogChoice[]): Catalogs {
  const values: Catalogs = { expense: [], income: [], merchant: [] }
  for (const { group, value, category } of items) {
    if (!category) values[group].push(value)
  }
  return values
}

export function placesByCategory(items: FinanceCatalogChoice[]): CategoryPlaces {
  const groups = new Map<string, { items: string[]; favorites: string[] }>()
  for (const { category, value, favorite } of items) {
    if (!category) continue
    const key = financeCatalogNameKey(category)
    const group = groups.get(key) ?? { items: [], favorites: [] }
    group.items.push(value)
    if (favorite) group.favorites.push(value)
    groups.set(key, group)
  }
  return groups
}

function sameChoice(left: FinanceCatalogChoice, right: FinanceCatalogChoice) {
  return (
    left.group === right.group &&
    financeCatalogNameKey(left.value) === financeCatalogNameKey(right.value) &&
    financeCatalogNameKey(left.category ?? '') === financeCatalogNameKey(right.category ?? '')
  )
}

export function useFinanceCatalog(owner: QueryOwner, enabled: boolean) {
  const client = useQueryClient()
  const key = [...financeKey(owner), 'catalog'] as const
  const data = useQuery({
    queryKey: key,
    enabled,
    queryFn: async ({ signal }) =>
      financeCatalogSchema.parse(
        await apiClient.get('/finance/catalog', { signal, headers: sessionHeaders(owner) })
      ),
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
        items: [...(previous?.items.filter((item) => !sameChoice(item, choice)) ?? []), choice],
      }))
      void client.invalidateQueries({ queryKey: key })
    },
  })
  const items = data.data?.items ?? []
  const catalogs = groups(items)
  const favorites = groups(items.filter(({ favorite }) => favorite))
  const categoryPlaces = placesByCategory(items)
  const management: CatalogManagement = {
    inspect: async (input) =>
      financeCatalogRenameImpactSchema.parse(
        await apiClient.post('/finance/catalog/rename/preview', input, {
          headers: sessionHeaders(owner),
        })
      ),
    rename: async (input) => {
      const session = captureQuerySession(client)
      const result = financeCatalogRenameImpactSchema.parse(
        await apiClient.put('/finance/catalog/rename', input, { headers: sessionHeaders(owner) })
      )
      if (isCurrentQuerySession(client, session)) {
        void client.invalidateQueries({ queryKey: financeKey(owner) })
      }
      return result
    },
  }
  return {
    catalogs,
    management,
    categoryPlaces,
    favorites,
    error: data.error ?? save.error,
    toggleFavorite: (group: FinanceCatalogChoice['group'], value: string, category?: string) => {
      if (save.isPending) return
      const choice = { group, value, category, favorite: false }
      save.mutate({
        ...choice,
        favorite: !items.find((item) => sameChoice(choice, item))?.favorite,
      })
    },
  }
}
