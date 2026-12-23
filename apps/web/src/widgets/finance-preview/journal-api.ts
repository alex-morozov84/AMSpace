import {
  financeFilterOptionsSchema,
  financeMonthlyReportSchema,
  type FinanceOperation,
  type FinanceOperationFilters,
  type FinanceOperationInput,
  type FinanceOperationList,
  financeOperationListSchema,
  financeOperationSchema,
  financeTotalsSchema,
} from '@amcore/shared'

import { apiClient } from '@/shared/api'
import { personalKey, type QueryOwner } from '@/shared/api/query-session'

import type { Operation } from './model'

import 'client-only'

const path = '/finance/operations'
export const financeKey = (owner: QueryOwner) => [...personalKey(owner), 'finance'] as const
const timeZone = 'Europe/Moscow'
type Cursor = FinanceOperationList['next']

const wallClock = new Intl.DateTimeFormat('sv-SE', {
  timeZone,
  dateStyle: 'short',
  timeStyle: 'short',
})

export function moscowMinute(date: Date) {
  return wallClock.format(date).replace(' ', 'T')
}

export function asJournalRow(row: FinanceOperation): Operation {
  return {
    id: row.id,
    kind: row.kind,
    at: moscowMinute(new Date(row.occurredAt)),
    instant: row.occurredAt,
    amount: row.amountMinor,
    category: row.category
      ? { value: row.category, mode: row.needsReview ? 'review' : undefined }
      : undefined,
    source: row.source,
    merchant: row.merchant ? { value: row.merchant } : undefined,
    description: row.description ?? undefined,
    note: row.note ?? undefined,
    trip: row.tripId ?? undefined,
    account: row.accountId ?? undefined,
    receiptLinks: row.receiptLinks,
    tags: row.tags,
    storedFiles: row.attachments,
    files: [],
  }
}

export function moscowInstant(minute: string): string {
  const local = new Date(minute + ':00.000Z')
  const offset = new Date(moscowMinute(local) + ':00.000Z').getTime() - local.getTime()
  return new Date(local.getTime() - offset).toISOString()
}

function toInput(row: Operation): FinanceOperationInput {
  return {
    kind: row.kind,
    occurredAt: row.instant ?? moscowInstant(row.at),
    amountMinor: row.amount,
    currency: 'RUB',
    category: row.category?.value ?? null,
    needsReview: !row.category || row.category.mode === 'review' || row.merchant?.mode === 'review',
    source:
      row.kind === 'income'
        ? row.source
          ? row.source.id
            ? { id: row.source.id }
            : { name: row.source.name }
          : null
        : undefined,
    merchant: row.merchant?.value ?? null,
    description: row.description || null,
    note: row.note || null,
    tripId: row.trip || null,
    accountId: row.account || null,
    receiptLinks: row.receiptLinks,
    tags: row.tagDraft?.map(({ id, name }) => (id ? { id } : { name })),
    catalogCategory: row.category?.mode === 'create' || undefined,
    attachMerchant: row.attachMerchant,
    catalogMerchant: row.merchant?.mode === 'create' || undefined,
  }
}

export function operationSearch(filters?: FinanceOperationFilters) {
  const search = new URLSearchParams()
  for (const [name, value] of Object.entries(filters ?? {})) {
    if (typeof value === 'string') search.set(name, value)
    else if (Array.isArray(value)) for (const item of value) search.append(name, item)
  }
  return search
}

export async function loadFilterOptions(owner: QueryOwner, signal: AbortSignal) {
  return financeFilterOptionsSchema.parse(
    await apiClient.get(path + '/filter-options', {
      signal,
      headers: sessionHeaders(owner),
    })
  )
}

export async function loadOperationTotals(
  owner: QueryOwner,
  filters: FinanceOperationFilters,
  signal: AbortSignal
) {
  return financeTotalsSchema.parse(
    await apiClient.get(path + '/totals?' + operationSearch(filters).toString(), {
      signal,
      headers: sessionHeaders(owner),
    })
  )
}

export async function loadMonthlyReport(
  owner: QueryOwner,
  filters: FinanceOperationFilters,
  signal: AbortSignal
) {
  return financeMonthlyReportSchema.parse(
    await apiClient.get(path + '/monthly-report?' + operationSearch(filters), {
      signal,
      headers: sessionHeaders(owner),
    })
  )
}

export async function listOperations(
  owner: QueryOwner,
  cursor: Cursor,
  signal: AbortSignal,
  filters?: FinanceOperationFilters
) {
  const search = operationSearch(filters)
  search.set('includeTags', 'true')
  search.set('includeSource', 'true')
  if (cursor) {
    search.set('before', cursor.occurredAt)
    search.set('beforeId', cursor.id)
  }
  return financeOperationListSchema.parse(
    await apiClient.get(path + '?' + search, {
      signal,
      headers: sessionHeaders(owner),
    })
  )
}

export function sessionHeaders(owner: QueryOwner) {
  return { 'x-amcore-context-session': owner.contextSession }
}

export async function saveOperation(owner: QueryOwner, row: Operation, editing: boolean) {
  const input = toInput(row)
  const options = { headers: sessionHeaders(owner) }
  const includeTags = '?includeTags=true&includeSource=true'
  const response = editing
    ? await apiClient.patch(path + '/' + encodeURIComponent(row.id) + includeTags, input, options)
    : await apiClient.post(path + includeTags, { ...input, id: row.id }, options)
  return financeOperationSchema.parse(response)
}

export function deleteOperation(owner: QueryOwner, id: string) {
  return apiClient.delete<void>(path + '/' + encodeURIComponent(id), {
    headers: sessionHeaders(owner),
  })
}
