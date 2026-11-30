import { createHash } from 'node:crypto'

import { Injectable } from '@nestjs/common'

import type { FinanceOperation, FinanceOperationInput, FinanceOperationList } from '@amcore/shared'

import { ConflictException, NotFoundException } from '../../common/exceptions/index.js'
import type { FinanceOperation as OperationRow } from '../../generated/prisma/client.js'

import { FinanceSessionService } from './finance-session.service.js'

const pageSize = 100
type ListQuery = { before?: string; beforeId?: string; after?: string; through?: string }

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
  }
}

@Injectable()
export class FinanceOperationsService {
  constructor(private readonly session: FinanceSessionService) {}

  list(ownerId: string, query: ListQuery): Promise<FinanceOperationList> {
    return this.session.forOwner(ownerId, async (db) => {
      const cursor = query.before && query.beforeId
      const rows = await db.financeOperation.findMany({
        where: {
          ownerId,
          occurredAt: {
            gt: query.after ? new Date(query.after) : undefined,
            lte: query.through ? new Date(query.through) : undefined,
          },
          OR: cursor
            ? [
                { occurredAt: { lt: new Date(query.before!) } },
                { occurredAt: new Date(query.before!), id: { lt: query.beforeId } },
              ]
            : undefined,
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
      .update(JSON.stringify({ ...data, amountMinor: input.amountMinor }))
      .digest('hex')
    return this.session.forOwner(ownerId, async (db) => {
      const { count } = await db.financeOperationReceipt.createMany({
        data: { ownerId, id, requestHash },
        skipDuplicates: true,
      })
      const key = { ownerId_id: { ownerId, id } }
      if (count)
        return toOperation(await db.financeOperation.create({ data: { ...data, ownerId, id } }))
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
      const [row] = await db.financeOperation.updateManyAndReturn({
        where: { ownerId, id },
        data: toColumns(input),
      })
      if (!row) throw new NotFoundException('Finance operation')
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
