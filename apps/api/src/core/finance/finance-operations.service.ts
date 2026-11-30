import { createHash } from 'node:crypto'

import { Injectable } from '@nestjs/common'

import type {
  FinanceFilterOptions,
  FinanceMonthlyReport,
  FinanceOperation,
  FinanceOperationFilters,
  FinanceOperationInput,
  FinanceOperationList,
  FinanceOperationListQuery,
  FinanceTotals,
} from '@amcore/shared'

import { ConflictException, NotFoundException } from '../../common/exceptions/index.js'
import type { FinanceOperation as OperationRow, Prisma } from '../../generated/prisma/client.js'

import { registerOperationChoices } from './finance-catalog.service.js'
import { FinanceSessionService } from './finance-session.service.js'

const pageSize = 100
export function operationFilter(
  ownerId: string,
  query: FinanceOperationFilters
): Prisma.FinanceOperationWhereInput {
  const categories = typeof query.category === 'string' ? [query.category] : query.category
  return {
    ownerId,
    kind: query.kind,
    accountId: query.accountId,
    tripId:
      query.tripId ??
      (query.tripScope === 'with'
        ? { not: null }
        : query.tripScope === 'without'
          ? null
          : undefined),
    occurredAt: {
      gt: query.after ? new Date(query.after) : undefined,
      lte: query.through ? new Date(query.through) : undefined,
    },
    OR:
      query.review || categories
        ? [
            ...(query.review ? [{ needsReview: true }] : []),
            ...(categories ? [{ category: { in: categories }, needsReview: false }] : []),
          ]
        : undefined,
  }
}

function toOperation(row: OperationRow): FinanceOperation {
  return {
    id: row.id,
    kind: row.kind,
    occurredAt: row.occurredAt.toISOString(),
    amountMinor: Number(row.amountMinor),
    currency: 'RUB',
    category: row.category,
    needsReview: row.needsReview,
    merchant: row.merchant,
    description: row.description,
    note: row.note,
    tripId: row.tripId,
    accountId: row.accountId ?? undefined,
    receiptLinks: row.receiptLinks.length ? row.receiptLinks : undefined,
  }
}

function toColumns(input: FinanceOperationInput): Omit<OperationRow, 'ownerId' | 'id'> {
  return {
    kind: input.kind,
    occurredAt: new Date(input.occurredAt),
    amountMinor: BigInt(input.amountMinor),
    currency: input.currency,
    category: input.category,
    needsReview: !input.category || input.needsReview,
    merchant: input.merchant,
    description: input.description,
    note: input.note,
    tripId: input.tripId ?? null,
    accountId: input.accountId ?? null,
    receiptLinks: input.receiptLinks ?? [],
  }
}

async function checkTrip(
  db: Prisma.TransactionClient,
  ownerId: string,
  input: FinanceOperationInput
): Promise<void> {
  if (!input.tripId) return
  if (input.kind !== 'expense') throw new ConflictException('Only expenses can belong to a trip')
  const trip = await db.financeTrip.findUnique({
    where: { ownerId_id: { ownerId, id: input.tripId } },
    select: { id: true },
  })
  if (!trip) throw new NotFoundException('Finance trip')
}

async function checkAccount(
  db: Prisma.TransactionClient,
  ownerId: string,
  accountId?: string | null
): Promise<void> {
  if (!accountId) return
  const account = await db.financeAccount.findUnique({
    where: { ownerId_id: { ownerId, id: accountId } },
    select: { id: true },
  })
  if (!account) throw new NotFoundException('Finance account')
}

@Injectable()
export class FinanceOperationsService {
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
        by: ['kind', 'occurredAt'],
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
      for (const { occurredAt, kind, _sum, _count } of timeline) {
        const month = format.format(occurredAt)
        const entry = months.get(month) ?? { income: 0n, expense: 0n, count: 0 }
        entry[kind] += _sum.amountMinor ?? 0n
        entry.count += _count
        months.set(month, entry)
      }
      return {
        months: Array.from(months, ([month, { income, expense, count }]) => ({
          month,
          income: String(income),
          expense: String(expense),
          count,
        })),
      }
    })
  }

  list(ownerId: string, query: FinanceOperationListQuery): Promise<FinanceOperationList> {
    return this.session.forOwner(ownerId, async (db) => {
      const cursor = query.before && query.beforeId
      const rows = await db.financeOperation.findMany({
        where: {
          AND: [
            operationFilter(ownerId, query),
            ...(cursor
              ? [
                  {
                    OR: [
                      { occurredAt: { lt: new Date(query.before!) } },
                      { occurredAt: new Date(query.before!), id: { lt: query.beforeId } },
                    ],
                  },
                ]
              : []),
          ],
        },
        orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
        take: pageSize + 1,
      })
      const last = rows.length > pageSize ? rows[pageSize - 1] : undefined
      return {
        items: rows.slice(0, pageSize).map(toOperation),
        next: last ? { occurredAt: last.occurredAt.toISOString(), id: last.id } : null,
      }
    })
  }

  create(ownerId: string, { id, ...input }: FinanceOperation): Promise<FinanceOperation> {
    const data = toColumns(input)
    const requestHash = createHash('sha256')
      .update(
        JSON.stringify({
          ...data,
          tripId: data.tripId ?? undefined,
          accountId: data.accountId ?? undefined,
          receiptLinks: data.receiptLinks.length ? data.receiptLinks : undefined,
          catalogCategory: input.catalogCategory || undefined,
          catalogMerchant: input.catalogMerchant || undefined,
          amountMinor: input.amountMinor,
        })
      )
      .digest('hex')
    return this.session.forOwner(ownerId, async (db) => {
      const { count } = await db.financeOperationReceipt.createMany({
        data: { ownerId, id, requestHash },
        skipDuplicates: true,
      })
      const key = { ownerId_id: { ownerId, id } }
      if (count) {
        await checkTrip(db, ownerId, input)
        await checkAccount(db, ownerId, input.accountId)
        await registerOperationChoices(db, ownerId, input)
        return toOperation(await db.financeOperation.create({ data: { ...data, ownerId, id } }))
      }
      const receipt = await db.financeOperationReceipt.findUniqueOrThrow({ where: key })
      if (receipt.requestHash !== requestHash)
        throw new ConflictException('Operation identifier already used')
      const row = await db.financeOperation.findUnique({ where: key })
      if (!row) throw new NotFoundException('Finance operation')
      return toOperation(row)
    })
  }

  update(ownerId: string, id: string, input: FinanceOperationInput): Promise<FinanceOperation> {
    return this.session.forOwner(ownerId, async (db) => {
      await checkTrip(db, ownerId, input)
      await checkAccount(db, ownerId, input.accountId)
      const [row] = await db.financeOperation.updateManyAndReturn({
        where: { ownerId, id },
        data: {
          ...toColumns(input),
          tripId: input.kind === 'income' ? null : input.tripId,
          receiptLinks: input.receiptLinks,
          accountId: input.accountId,
        },
      })
      if (!row) throw new NotFoundException('Finance operation')
      await registerOperationChoices(db, ownerId, input)
      return toOperation(row)
    })
  }

  remove(ownerId: string, id: string): Promise<void> {
    return this.session.forOwner(ownerId, async (db) => {
      const { count } = await db.financeOperation.deleteMany({ where: { ownerId, id } })
      if (!count) throw new NotFoundException('Finance operation')
    })
  }
}
