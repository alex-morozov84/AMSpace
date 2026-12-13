import {
  type AccountChange,
  accountDirectorySchema,
  financeComparisonSchema,
  financeSnapshotSchema,
} from '@amcore/shared'

import { apiClient } from '@/shared/api'
import type { QueryOwner } from '@/shared/api/query-session'

import { moscowInstant, sessionHeaders } from './journal-api'
import type { Point } from './model'

import 'client-only'

const path = '/finance/balances'

export async function loadBalances(owner: QueryOwner, signal: AbortSignal) {
  return accountDirectorySchema.parse(
    await apiClient.get(path + '/directory', { headers: sessionHeaders(owner), signal })
  )
}

export async function changeAccounts(owner: QueryOwner, command: AccountChange) {
  return accountDirectorySchema.parse(
    await apiClient.put(path + '/directory', command, { headers: sessionHeaders(owner) })
  )
}

export async function loadComparison(
  owner: QueryOwner,
  start: string,
  end: string,
  signal: AbortSignal
) {
  const query = new URLSearchParams({ start, end, intervals: 'true' })
  return financeComparisonSchema.parse(
    await apiClient.get(path + '/comparison?' + query, {
      headers: sessionHeaders(owner),
      signal,
    })
  )
}

export async function savePoint(owner: QueryOwner, point: Point) {
  return financeSnapshotSchema.parse(
    await apiClient.put(
      path + '/snapshot',
      {
        id: point.id,
        capturedAt: point.instant ?? moscowInstant(point.at),
        note: point.note || null,
        balances: Object.entries(point.balances).map(([accountId, amountMinor]) => ({
          accountId,
          amountMinor,
        })),
      },
      { headers: sessionHeaders(owner) }
    )
  )
}
