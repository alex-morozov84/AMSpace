import {
  type FinanceOperation,
  type FinanceOperationInput,
  type FinanceOperationList,
  financeOperationListSchema,
  financeOperationSchema,
} from '@amcore/shared'

import { apiClient } from '@/shared/api'
import type { QueryOwner } from '@/shared/api/query-session'

import type { Operation } from './model'

import 'client-only'

const path = '/finance/operations'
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
    amount: row.amountMinor,
    category: row.category
      ? { value: row.category, mode: row.needsReview ? 'review' : undefined }
      : undefined,
    merchant: row.merchant ? { value: row.merchant } : undefined,
    description: row.description ?? undefined,
    note: row.note ?? undefined,
    files: [],
  }
}

function toInput(row: Operation): FinanceOperationInput {
  const local = new Date(row.at + ':00.000Z')
  const offset = new Date(moscowMinute(local) + ':00.000Z').getTime() - local.getTime()
  return {
    kind: row.kind,
    occurredAt: new Date(local.getTime() - offset).toISOString(),
    amountMinor: row.amount,
    currency: 'RUB',
    category: row.category?.value ?? null,
    needsReview: !row.category || row.category.mode === 'review' || row.merchant?.mode === 'review',
    merchant: row.merchant?.value ?? null,
    description: row.description || null,
    note: row.note || null,
  }
}

export async function listOperations(owner: QueryOwner, cursor: Cursor, signal: AbortSignal) {
  const query = cursor
    ? '?' + new URLSearchParams({ before: cursor.occurredAt, beforeId: cursor.id })
    : ''
  return financeOperationListSchema.parse(
    await apiClient.get(path + query, {
      signal,
      headers: sessionHeaders(owner),
    })
  )
}

function sessionHeaders(owner: QueryOwner) {
  return { 'x-amcore-context-session': owner.contextSession }
}

export async function saveOperation(owner: QueryOwner, row: Operation, editing: boolean) {
  const input = toInput(row)
  const options = { headers: sessionHeaders(owner) }
  const response = editing
    ? await apiClient.patch(path + '/' + encodeURIComponent(row.id), input, options)
    : await apiClient.post(path, { ...input, id: row.id }, options)
  return financeOperationSchema.parse(response)
}

export function deleteOperation(owner: QueryOwner, id: string) {
  return apiClient.delete<void>(path + '/' + encodeURIComponent(id), {
    headers: sessionHeaders(owner),
  })
}
