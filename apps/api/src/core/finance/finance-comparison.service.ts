import { Injectable } from '@nestjs/common'

import type { FinanceComparison } from '@amcore/shared'

import { ConflictException, NotFoundException } from '../../common/exceptions/index.js'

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

  compare(ownerId: string, start: string, end: string): Promise<FinanceComparison> {
    return this.session.forOwner(ownerId, async (db) => {
      const points = await db.financeSnapshot.findMany({
        where: { ownerId, id: { in: [start, end] } },
        include: { balances: true },
      })
      const first = points.find((point) => point.id === start)
      const last = points.find((point) => point.id === end)
      if (!first || !last) throw new NotFoundException('Finance snapshot')
      if (first.capturedAt >= last.capturedAt)
        throw new ConflictException('Snapshot order is invalid')
      const totals = await db.financeOperation.groupBy({
        by: ['kind'],
        where: { ownerId, occurredAt: { gt: first.capturedAt, lte: last.capturedAt } },
        _sum: { amountMinor: true },
        _count: true,
      })
      return summarize(
        first.balances,
        last.balances,
        totals.find(({ kind }) => kind === 'income')?._sum.amountMinor ?? 0n,
        totals.find(({ kind }) => kind === 'expense')?._sum.amountMinor ?? 0n,
        totals.reduce((sum, item) => sum + item._count, 0)
      )
    })
  }
}
