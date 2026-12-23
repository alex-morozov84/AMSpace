import { useState } from 'react'
import type { FinanceIncomeReportQuery, FinanceOperationList } from '@amcore/shared'
import { skipToken, useInfiniteQuery, useQuery } from '@tanstack/react-query'

import { retryRateLimitedRead } from '@/shared/api/query-client'
import { personalKey, type QueryOwner } from '@/shared/api/query-session'

import { loadIncomeReport, loadIncomeReportOperations } from './income-report-api'
import { type IncomeSelection, incomeSelectionParams } from './income-selection'
import { asJournalRow, financeKey } from './journal-api'
import type { ReportBounds } from './reconciliation'
import { initialIncomeReportScope, type ReportAccountScope } from './report-period'

import 'client-only'

type Selection = ReturnType<typeof initialIncomeReportScope> & {
  month?: string
  operationId?: string
  incomeSelection?: IncomeSelection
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
    retry: retryRateLimitedRead,
    queryFn: owner && query ? ({ signal }) => loadIncomeReport(owner, query, signal) : skipToken,
  })
  const report = summary.data
  const details =
    query && report?.months.some((entry) => entry.month === month) && month
      ? { ...query, month }
      : undefined
  const operations = useInfiniteQuery({
    queryKey: [...key, 'month', details],
    retry: retryRateLimitedRead,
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
  const { after, through, accountScope, month, operationId } = value
  const selection = incomeSelectionParams(value.incomeSelection)
  const query = { after, through, accountScope, ...selection }
  const { summary, report, operations, details } = useIncomeReportQueries(owner, query, month)
  const loaded = details ? (operations.data?.pages.flatMap(({ items }) => items) ?? []) : []
  const rows = [...new Map(loaded.map((item) => [item.id, item])).values()].map(asJournalRow)

  const scopeIsDefault =
    after === initial.after && through === initial.through && accountScope === initial.accountScope

  const selectionIsDefault = !selection.groupIds && !selection.categoryIds

  return {
    summary,
    report,
    operations,
    rows,
    operation: rows.find(({ id }) => id === operationId),
    period: { after, through },
    accountScope,
    month: details?.month,
    incomeSelection: value.incomeSelection ?? {},
    setIncomeSelection: (incomeSelection: IncomeSelection) =>
      select({ incomeSelection, month: undefined, operationId: undefined }),
    isDefault: scopeIsDefault && selectionIsDefault,
    scopeIsDefault,
    selectionIsDefault,
    resetScope: () => select({ ...initial, month: undefined, operationId: undefined }),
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
        incomeSelection: undefined,
        month: undefined,
        operationId: undefined,
      }),
  }
}
