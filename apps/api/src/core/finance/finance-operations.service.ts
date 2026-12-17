import { createHash } from 'node:crypto'

import { Injectable } from '@nestjs/common'

import type {
  FinanceOperation,
  FinanceOperationInput,
  FinanceOperationList,
  FinanceOperationListQuery,
  FinanceTag,
} from '@amcore/shared'

import { ConflictException, NotFoundException } from '../../common/exceptions/index.js'
import type { FinanceOperation as OperationRow, Prisma } from '../../generated/prisma/client.js'

import { asAttachment } from './finance-attachment-data.js'
import { registerOperationChoices } from './finance-catalog.service.js'
import { lockFinanceCatalog } from './finance-catalog-rename.js'
import { operationFilter } from './finance-operation-filter.js'
import { FinanceSessionService } from './finance-session.service.js'
import { resolveIncomeSource, sourceRef } from './finance-sources.js'
import { operationTags, replaceOperationTags } from './finance-tags.js'
export const financeOperationPageSize = 100
function toOperation(
  row: Omit<OperationRow, 'sourceId'> & {
    source?: { id: string; name: string } | null
    attachments?: Parameters<typeof asAttachment>[0][]
    tags?: { tag: FinanceTag }[]
  },
  includeTags: boolean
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
    source: row.source ? { id: row.source.id, name: row.source.name } : undefined,
    description: row.description,
    note: row.note,
    tripId: row.tripId,
    accountId: row.accountId ?? undefined,
    receiptLinks: row.receiptLinks.length ? row.receiptLinks : undefined,
    tags: includeTags && row.tags?.length ? row.tags.map(({ tag }) => tag) : undefined,
    attachments: row.attachments?.length ? row.attachments.map(asAttachment) : undefined,
  }
}

function toColumns(
  input: FinanceOperationInput
): Omit<OperationRow, 'ownerId' | 'id' | 'sourceId'> {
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

export async function listFinanceOperations(
  db: Prisma.TransactionClient,
  filter: Prisma.FinanceOperationWhereInput,
  query: Pick<FinanceOperationListQuery, 'before' | 'beforeId' | 'includeSource' | 'includeTags'>
): Promise<FinanceOperationList> {
  const cursor = query.before && query.beforeId
  const rows = await db.financeOperation.findMany({
    where: {
      AND: [
        filter,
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
      source: query.includeSource ? sourceRef : false,
      tags: operationTags,
      attachments: {
        where: { state: 'ready' },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      },
    },
    orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
    take: financeOperationPageSize + 1,
  })
  const last =
    rows.length > financeOperationPageSize ? rows[financeOperationPageSize - 1] : undefined
  return {
    items: rows
      .slice(0, financeOperationPageSize)
      .map((row) => toOperation(row, query.includeTags === 'true')),
    next: last ? { occurredAt: last.occurredAt.toISOString(), id: last.id } : null,
  }
}

@Injectable()
export class FinanceOperationsService {
  constructor(private readonly session: FinanceSessionService) {}

  list(ownerId: string, query: FinanceOperationListQuery): Promise<FinanceOperationList> {
    return this.session.forOwner(ownerId, (db) =>
      listFinanceOperations(db, operationFilter(ownerId, query), query)
    )
  }

  create(
    ownerId: string,
    { id, ...input }: FinanceOperationInput & { id: string },
    includeTags = false,
    includeSource = false
  ): Promise<FinanceOperation> {
    const withTags = includeTags || input.tags !== undefined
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
          attachMerchant: input.attachMerchant,
          source: input.source ?? undefined,
          tags: input.tags?.length ? input.tags : undefined,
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
        const sourceId = await resolveIncomeSource(db, ownerId, input)
        await db.financeOperation.create({
          data: { ...data, ownerId, id, sourceId: sourceId ?? undefined },
          select: { id: true },
        })
        await replaceOperationTags(db, ownerId, id, input.tags)
        return toOperation(
          await db.financeOperation.findUniqueOrThrow({
            where: key,
            omit: { sourceId: true },
            include: { source: includeSource ? sourceRef : false, tags: operationTags },
          }),
          withTags
        )
      }
      const receipt = await db.financeOperationReceipt.findUniqueOrThrow({ where: key })
      if (receipt.requestHash !== requestHash)
        throw new ConflictException('Operation identifier already used')
      const row = await db.financeOperation.findUnique({
        where: key,
        omit: { sourceId: true },
        include: { source: includeSource ? sourceRef : false, tags: operationTags },
      })
      if (!row) throw new NotFoundException('Finance operation')
      return toOperation(row, withTags)
    })
  }

  update(
    ownerId: string,
    id: string,
    input: FinanceOperationInput,
    includeTags = false,
    includeSource = false
  ): Promise<FinanceOperation> {
    return this.session.forOwner(ownerId, async (db) => {
      await lockFinanceCatalog(db, ownerId)
      await checkTrip(db, ownerId, input)
      await checkAccount(db, ownerId, input.accountId)
      const [row] = await db.financeOperation.updateManyAndReturn({
        where: { ownerId, id },
        data: {
          ...toColumns(input),
          sourceId: await resolveIncomeSource(db, ownerId, input, id),
          tripId: input.kind === 'income' ? null : input.tripId,
          receiptLinks: input.receiptLinks,
          accountId: input.accountId,
        },
      })
      if (!row) throw new NotFoundException('Finance operation')
      await registerOperationChoices(db, ownerId, input)
      await replaceOperationTags(db, ownerId, id, input.tags)
      return toOperation(
        await db.financeOperation.findUniqueOrThrow({
          where: { ownerId_id: { ownerId, id } },
          omit: { sourceId: true },
          include: { source: includeSource ? sourceRef : false, tags: operationTags },
        }),
        includeTags || input.tags !== undefined
      )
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
