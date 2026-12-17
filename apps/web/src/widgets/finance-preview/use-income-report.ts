import { useState } from 'react'
import type { FinanceIncomeReportQuery, FinanceOperationList } from '@amcore/shared'
import { skipToken, useInfiniteQuery, useQuery } from '@tanstack/react-query'

import { personalKey, type QueryOwner } from '@/shared/api/query-session'

import { useCatalogGroups } from './catalog-resource'
import { loadIncomeReport, loadIncomeReportOperations } from './income-report-api'
import { asJournalRow, financeKey } from './journal-api'
import type { ReportBounds } from './reconciliation'
import { initialIncomeReportScope, type ReportAccountScope } from './report-period'

import 'client-only'

type Selection = ReturnType<typeof initialIncomeReportScope> & {
  groupId?: string
  categoryId?: string
  month?: string
  operationId?: string
}

function useReportSelection(owner: QueryOwner | null, initialBounds?: ReportBounds) {
  const identity = JSON.stringify([
    ...personalKey(owner),
    initialBounds?.after,
    initialBounds?.through,
  ])
  const [stored, setStored] = useState(() => ({
    identity,
    value: initialIncomeReportScope(initialBounds) as Selection,
  }))
  const initial = initialIncomeReportScope(initialBounds)
  const value: Selection = stored.identity === identity ? stored.value : initial
  if (stored.identity !== identity) setStored({ identity, value })

  function select(change: Partial<Selection>) {
    setStored((state) => ({ identity, value: { ...state.value, ...change } }))
  }
  return { value, initial, select }
}

function useIncomeReportQueries(
  owner: QueryOwner | null,
  query?: FinanceIncomeReportQuery,
  month?: string
) {
  // Existing journal, account and catalog mutations invalidate this prefix.
  const key = owner
    ? [...financeKey(owner), 'operations', 'income-report']
    : ['inactive-income-report']
  const summary = useQuery({
    queryKey: [...key, 'summary', query],
    queryFn: owner && query ? ({ signal }) => loadIncomeReport(owner, query, signal) : skipToken,
  })
  const report = summary.isError ? undefined : summary.data
  const details =
    query && report?.months.some((entry) => entry.month === month) && month
      ? { ...query, month }
      : undefined
  const operations = useInfiniteQuery({
    queryKey: [...key, 'month', details],
    queryFn:
      owner && details
        ? ({ pageParam, signal }) => loadIncomeReportOperations(owner, details, pageParam, signal)
        : skipToken,
    initialPageParam: null as FinanceOperationList['next'],
    getNextPageParam: (last) => last.next,
  })

  return { summary, report, operations, details }
}

export function useIncomeReport(owner: QueryOwner | null, initialBounds?: ReportBounds) {
  const { value, initial, select } = useReportSelection(owner, initialBounds)
  const { after, through, accountScope, groupId, categoryId, month, operationId } = value
  const groups = useCatalogGroups(owner ?? undefined, 'income')
  const group = groups.isError ? undefined : groups.data?.find(({ id }) => id === groupId)
  const query = group ? { after, through, accountScope, groupId: group.id, categoryId } : undefined
  const { summary, report, operations, details } = useIncomeReportQueries(owner, query, month)
  const rows =
    details && !operations.isError
      ? (operations.data?.pages.flatMap(({ items }) => items.map(asJournalRow)) ?? [])
      : []

  return {
    groups,
    summary,
    report,
    operations,
    rows,
    operation: rows.find(({ id }) => id === operationId),
    period: { after, through },
    accountScope,
    groupId: group?.id,
    categoryId: group ? categoryId : undefined,
    month: details?.month,
    isDefault:
      after === initial.after &&
      through === initial.through &&
      accountScope === initial.accountScope &&
      !groupId,
    selectGroup: (next?: string) => {
      if (next !== groupId && (!next || groups.data?.some(({ id }) => id === next)))
        select({ groupId: next, categoryId: undefined, month: undefined, operationId: undefined })
    },
    selectCategory: (next?: string) => {
      if (next !== categoryId && (!next || report?.categories.some(({ id }) => id === next)))
        select({ categoryId: next, month: undefined, operationId: undefined })
    },
    selectMonth: (next?: string) => {
      if (!next || report?.months.some((entry) => entry.month === next))
        select({ month: next, operationId: undefined })
    },
    selectOperation: (next?: string) => {
      if (!next || rows.some(({ id }) => id === next)) select({ operationId: next })
    },
    setPeriod: (next: ReportBounds) => {
      if (next.after !== after || next.through !== through)
        select({ ...next, month: undefined, operationId: undefined })
    },
    setAccountScope: (next: ReportAccountScope) => {
      if (next !== accountScope)
        select({ accountScope: next, month: undefined, operationId: undefined })
    },
    reset: () =>
      select({
        ...initial,
        groupId: undefined,
        categoryId: undefined,
        month: undefined,
        operationId: undefined,
      }),
  }
}
