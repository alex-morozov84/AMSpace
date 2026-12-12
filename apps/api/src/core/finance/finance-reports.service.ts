import { Injectable } from '@nestjs/common'

import type {
  FinanceFilterOptions,
  FinanceMonthlyReport,
  FinanceOperationFilters,
  FinanceTotals,
} from '@amcore/shared'

import { operationFilter } from './finance-operation-filter.js'
import { FinanceSessionService } from './finance-session.service.js'

@Injectable()
export class FinanceReportsService {
  constructor(private readonly session: FinanceSessionService) {}

  filterOptions(ownerId: string): Promise<FinanceFilterOptions> {
    return this.session.forOwner(ownerId, async (db) => {
      const groups = await db.financeOperation.groupBy({
        by: ['kind', 'category', 'needsReview'],
        where: { ownerId },
      })
      const options: FinanceFilterOptions = { expense: [], income: [], review: [] }
      for (const { kind, category, needsReview } of groups) {
        if (needsReview && !options.review.includes(kind)) options.review.push(kind)
        if (!needsReview && category) options[kind].push(category)
      }
      return options
    })
  }

  totals(ownerId: string, filters: FinanceOperationFilters): Promise<FinanceTotals> {
    return this.session.forOwner(ownerId, async (db) => {
      const groups = await db.financeOperation.groupBy({
        by: ['kind'],
        where: operationFilter(ownerId, filters),
        _sum: { amountMinor: true },
        _count: true,
      })
      const totals: FinanceTotals = { income: '0', expense: '0', count: 0 }
      for (const { kind, _sum, _count } of groups) {
        totals[kind] = String(_sum.amountMinor ?? 0n)
        totals.count += _count
      }
      return totals
    })
  }

  monthly(ownerId: string, filters: FinanceOperationFilters): Promise<FinanceMonthlyReport> {
    return this.session.forOwner(ownerId, async (db) => {
      const timeline = await db.financeOperation.groupBy({
        by: ['kind', 'occurredAt', 'tripId'],
        where: operationFilter(ownerId, filters),
        _sum: { amountMinor: true },
        _count: true,
        orderBy: { occurredAt: 'asc' },
      })
      const format = new Intl.DateTimeFormat('sv-SE', {
        timeZone: 'Europe/Moscow',
        year: 'numeric',
        month: '2-digit',
      })
      const months = new Map<string, { income: bigint; expense: bigint; count: number }>()
      const trips = new Map<
        string,
        { tripId: string; month: string; expense: bigint; count: number }
      >()
      for (const { occurredAt, kind, tripId, _sum, _count } of timeline) {
        const month = format.format(occurredAt)
        const entry = months.get(month) ?? { income: 0n, expense: 0n, count: 0 }
        entry[kind] += _sum.amountMinor ?? 0n
        entry.count += _count
        months.set(month, entry)
        if (tripId && kind === 'expense') {
          const key = month + ':' + tripId
          const trip = trips.get(key) ?? { tripId, month, expense: 0n, count: 0 }
          trip.expense += _sum.amountMinor ?? 0n
          trip.count += _count
          trips.set(key, trip)
        }
      }
      const tagBreakdown = filters.tag
        ? await db.financeOperation.groupBy({
            by: ['category'],
            where: {
              ...operationFilter(ownerId, filters),
              kind: filters.kind === 'income' ? { in: [] } : 'expense',
            },
            _sum: { amountMinor: true },
            orderBy: { _sum: { amountMinor: 'desc' } },
          })
        : undefined
      return {
        tagBreakdown: tagBreakdown?.map(({ category, _sum }) => ({
          category,
          expense: String(_sum.amountMinor ?? 0n),
        })),
        trips: Array.from(trips.values(), (trip) => ({ ...trip, expense: String(trip.expense) })),
        months: Array.from(months, ([month, { income, expense, count }]) => ({
          month,
          income: String(income),
          expense: String(expense),
          count,
        })),
      }
    })
  }
}
