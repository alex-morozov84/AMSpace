import { Injectable } from '@nestjs/common'

import type { FinanceComparison } from '@amcore/shared'

import { ConflictException, NotFoundException } from '../../common/exceptions/index.js'

import { lockFinanceCatalog } from './finance-catalog-rename.js'
import { operationFilter } from './finance-operation-filter.js'
import { FinanceSessionService } from './finance-session.service.js'

type Balances = Array<{ accountId: string; amountMinor: bigint }>

function summarize(
  first: Balances,
  last: Balances,
  income: bigint,
  expense: bigint,
  operationCount: number
): FinanceComparison {
  const total = (balances: Balances): bigint =>
    balances.reduce((sum, item) => sum + item.amountMinor, 0n)
  const change = total(last) - total(first)
  const starting = new Set(first.map(({ accountId }) => accountId))
  return {
    changeMinor: String(change),
    incomeMinor: String(income),
    expenseMinor: String(expense),
    differenceMinor: String(change - income + expense),
    accountsChanged:
      first.length !== last.length || last.some(({ accountId }) => !starting.has(accountId)),
    operationCount,
  }
}

@Injectable()
export class FinanceComparisonService {
  constructor(private readonly session: FinanceSessionService) {}

  compare(
    ownerId: string,
    start: string,
    end: string,
    includeIntervals = false
  ): Promise<FinanceComparison> {
    return this.session.forOwner(ownerId, async (db) => {
      // Keep includeInTotal stable across the balance and operation queries.
      await lockFinanceCatalog(db, ownerId)
      const endpoints = await db.financeSnapshot.findMany({
        where: { ownerId, id: { in: [start, end] } },
        select: { id: true, capturedAt: true },
      })
      const first = endpoints.find((point) => point.id === start)
      const last = endpoints.find((point) => point.id === end)
      if (!first || !last) throw new NotFoundException('Finance snapshot')
      if (first.capturedAt >= last.capturedAt)
        throw new ConflictException('Snapshot order is invalid')
      const points = await db.financeSnapshot.findMany({
        where: { ownerId, capturedAt: { gte: first.capturedAt, lte: last.capturedAt } },
        orderBy: { capturedAt: 'asc' },
        select: {
          id: true,
          capturedAt: true,
          balances: {
            where: { account: { includeInTotal: true } },
            select: { accountId: true, amountMinor: true },
          },
        },
      })
      const from = points[0],
        to = points.at(-1)
      if (from?.id !== start || to?.id !== end) throw new ConflictException('Snapshots changed')
      const rows = await db.financeOperation.groupBy({
        by: ['occurredAt', 'kind'],
        where: operationFilter(ownerId, {
          after: from.capturedAt.toISOString(),
          through: to.capturedAt.toISOString(),
          reconciliation: 'true',
        }),
        _sum: { amountMinor: true },
        _count: true,
        orderBy: { occurredAt: 'asc' },
      })
      const total = { income: 0n, expense: 0n, count: 0 }
      let cursor = 0
      const intervals = points.slice(1).map((right, index) => {
        const left = points[index]!
        const part = { income: 0n, expense: 0n, count: 0 }
        while (cursor < rows.length && rows[cursor]!.occurredAt <= right.capturedAt) {
          const row = rows[cursor++]!
          part[row.kind] += row._sum.amountMinor ?? 0n
          part.count += row._count
        }
        total.income += part.income
        total.expense += part.expense
        total.count += part.count
        const { differenceMinor } = summarize(
          left.balances,
          right.balances,
          part.income,
          part.expense,
          part.count
        )
        return { start: left.id, end: right.id, differenceMinor }
      })
      return {
        ...summarize(from.balances, to.balances, total.income, total.expense, total.count),
        ...(includeIntervals && { intervals }),
      }
    })
  }
}
