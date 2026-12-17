import {
  type FinanceIncomeReportOperationsQuery,
  type FinanceIncomeReportQuery,
  financeIncomeReportSchema,
  type FinanceOperationList,
  financeOperationListSchema,
} from '@amcore/shared'

import { apiClient } from '@/shared/api'
import type { QueryOwner } from '@/shared/api/query-session'

import { operationSearch, sessionHeaders } from './journal-api'

import 'client-only'

const path = '/finance/operations/income-report'

export async function loadIncomeReport(
  owner: QueryOwner,
  query: FinanceIncomeReportQuery,
  signal: AbortSignal
) {
  return financeIncomeReportSchema.parse(
    await apiClient.get(path + '?' + operationSearch(query), {
      signal,
      headers: sessionHeaders(owner),
    })
  )
}

export async function loadIncomeReportOperations(
  owner: QueryOwner,
  query: FinanceIncomeReportOperationsQuery,
  cursor: FinanceOperationList['next'],
  signal: AbortSignal
) {
  const search = operationSearch(query)
  if (cursor) {
    search.set('before', cursor.occurredAt)
    search.set('beforeId', cursor.id)
  }
  return financeOperationListSchema.parse(
    await apiClient.get(path + '/operations?' + search, { signal, headers: sessionHeaders(owner) })
  )
}
