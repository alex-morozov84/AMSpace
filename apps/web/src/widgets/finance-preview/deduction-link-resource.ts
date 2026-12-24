import {
  type FinanceDeductionLinkCommand,
  type FinanceDeductionLinks,
  financeDeductionLinkSchema,
  financeDeductionLinksSchema,
} from '@amcore/shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { apiClient } from '@/shared/api'
import { retryRateLimitedRead } from '@/shared/api/query-client'
import {
  captureQuerySession,
  isCurrentQuerySession,
  type QueryOwner,
} from '@/shared/api/query-session'

import { financeKey, sessionHeaders } from './journal-api'

const path = '/finance/catalog/deduction-links'

export function useDeductionLink(owner: QueryOwner, expenseId: string) {
  const client = useQueryClient()
  const key = [...financeKey(owner), 'catalog-management', 'deduction-links']
  const links = useQuery({
    queryKey: key,
    retry: retryRateLimitedRead,
    queryFn: async ({ signal }) =>
      financeDeductionLinksSchema.parse(
        await apiClient.get(path, { headers: sessionHeaders(owner), signal })
      ),
  })
  const save = useMutation({
    retry: false,
    mutationFn: async (command: Pick<FinanceDeductionLinkCommand, 'target' | 'expectedTarget'>) =>
      financeDeductionLinkSchema.parse(
        await apiClient.put(
          path,
          { ...command, expenseCategoryId: expenseId, acknowledgeRecalculation: true },
          { headers: sessionHeaders(owner) }
        )
      ),
    onMutate: () => captureQuerySession(client),
    onSuccess: async (link, _command, session) => {
      if (!isCurrentQuerySession(client, session)) return
      await client.cancelQueries({ queryKey: key })
      if (!isCurrentQuerySession(client, session)) return
      client.setQueryData<FinanceDeductionLinks>(key, (previous) => {
        const items = (previous?.items ?? []).filter(
          ({ expenseCategoryId }) => expenseCategoryId !== expenseId
        )
        const { target } = link
        return { items: target ? [...items, { expenseCategoryId: expenseId, target }] : items }
      })
      void client.invalidateQueries({
        queryKey: [...financeKey(owner), 'operations', 'income-report'],
      })
      void client.invalidateQueries({ queryKey: key, refetchType: 'none' })
    },
  })
  const currentLink = links.data?.items.find(
    ({ expenseCategoryId }) => expenseCategoryId === expenseId
  )
  return { links, save, currentLink, current: currentLink?.target ?? null }
}
