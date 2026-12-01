import { createHash } from 'node:crypto'

import { Injectable } from '@nestjs/common'

import type {
  FinanceOperation,
  FinanceOperationInput,
  FinanceOperationList,
  FinanceOperationListQuery,
} from '@amcore/shared'

import { ConflictException, NotFoundException } from '../../common/exceptions/index.js'
import type { FinanceOperation as OperationRow, Prisma } from '../../generated/prisma/client.js'

import { asAttachment } from './finance-attachment-data.js'
import { registerOperationChoices } from './finance-catalog.service.js'
import { lockFinanceCatalog } from './finance-catalog-rename.js'
import { operationFilter } from './finance-operation-filter.js'
import { FinanceSessionService } from './finance-session.service.js'

const pageSize = 100
function toOperation(
  row: OperationRow & { attachments?: Parameters<typeof asAttachment>[0][] }
): FinanceOperation {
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
    attachments: row.attachments?.length ? row.attachments.map(asAttachment) : undefined,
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
        include: {
          attachments: {
            where: { state: 'ready' },
            orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
          },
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

  create(
    ownerId: string,
    { id, ...input }: FinanceOperationInput & { id: string }
  ): Promise<FinanceOperation> {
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
      await lockFinanceCatalog(db, ownerId)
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
      await lockFinanceCatalog(db, ownerId)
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
      await lockFinanceCatalog(db, ownerId)
      const { count } = await db.financeOperation.deleteMany({ where: { ownerId, id } })
      if (!count) throw new NotFoundException('Finance operation')
    })
  }
}
