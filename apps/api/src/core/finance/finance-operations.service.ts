import { createHash } from 'node:crypto'

import { Injectable } from '@nestjs/common'

import type { FinanceOperation, FinanceOperationInput, FinanceOperationList } from '@amcore/shared'

import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '../../common/exceptions/index.js'
import type { FinanceOperation as OperationRow, Prisma } from '../../generated/prisma/client.js'
import { PrismaService } from '../../prisma/index.js'
import { PortalAccessService } from '../organizations/portal-access.service.js'

const pageSize = 100
type ListQuery = { before?: string; beforeId?: string }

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
  constructor(
    private readonly prisma: PrismaService,
    private readonly portalAccess: PortalAccessService
  ) {}

  private forOwner<T>(
    ownerId: string,
    operation: (db: Prisma.TransactionClient) => Promise<T>
  ): Promise<T> {
    return this.prisma.$transaction(async (db) => {
      if (!(await this.portalAccess.read(ownerId, db)).apps.includes('finance')) {
        throw new ForbiddenException('Finance application access is required')
      }
      return operation(db)
    })
  }

  list(ownerId: string, query: ListQuery): Promise<FinanceOperationList> {
    return this.forOwner(ownerId, async (db) => {
      const cursor = query.before && query.beforeId
      const rows = await db.financeOperation.findMany({
        where: {
          ownerId,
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
    return this.forOwner(ownerId, async (db) => {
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
    return this.forOwner(ownerId, async (db) => {
      const [row] = await db.financeOperation.updateManyAndReturn({
        where: { ownerId, id },
        data: toColumns(input),
      })
      if (!row) throw new NotFoundException('Finance operation')
      return toOperation(row)
    })
  }

  remove(ownerId: string, id: string): Promise<void> {
    return this.forOwner(ownerId, async (db) => {
      const { count } = await db.financeOperation.deleteMany({ where: { ownerId, id } })
      if (!count) throw new NotFoundException('Finance operation')
    })
  }
}
