import {
  financeAccountGroupSchema,
  financeAccountSchema,
  financeBalancesSchema,
  financeComparisonSchema,
  financeSnapshotSchema,
} from '@amcore/shared'

import { apiClient } from '@/shared/api'
import type { QueryOwner } from '@/shared/api/query-session'

import { moscowInstant, sessionHeaders } from './journal-api'
import type { Account, AccountGroup, Point } from './model'

import 'client-only'

const path = '/finance/balances'

export async function loadBalances(owner: QueryOwner, signal: AbortSignal) {
  return financeBalancesSchema.parse(
    await apiClient.get(path, { headers: sessionHeaders(owner), signal })
  )
}

export async function loadComparison(
  owner: QueryOwner,
  start: string,
  end: string,
  signal: AbortSignal
) {
  const query = new URLSearchParams({ start, end })
  return financeComparisonSchema.parse(
    await apiClient.get(path + '/comparison?' + query, {
      headers: sessionHeaders(owner),
      signal,
    })
  )
}

export async function saveAccount(owner: QueryOwner, account: Account) {
  return financeAccountSchema.parse(
    await apiClient.put(
      path + '/account',
      {
        ...account,
        archived: account.archived ?? false,
      },
      { headers: sessionHeaders(owner) }
    )
  )
}

export async function saveAccountGroup(owner: QueryOwner, group: AccountGroup) {
  return financeAccountGroupSchema.parse(
    await apiClient.put(path + '/group', group, { headers: sessionHeaders(owner) })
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
