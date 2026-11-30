import { Injectable } from '@nestjs/common'

import type { FinanceAccount, FinanceBalances, FinanceSnapshot } from '@amcore/shared'

import { ConflictException, NotFoundException } from '../../common/exceptions/index.js'
import { Prisma } from '../../generated/prisma/client.js'

import { FinanceSessionService } from './finance-session.service.js'

@Injectable()
export class FinanceBalancesService {
  constructor(private readonly session: FinanceSessionService) {}

  list(ownerId: string): Promise<FinanceBalances> {
    return this.session.forOwner(ownerId, async (db) => {
      const accounts = await db.financeAccount.findMany({
        where: { ownerId },
        orderBy: [{ archived: 'asc' }, { nameKey: 'asc' }],
        select: { id: true, name: true, archived: true },
      })
      const snapshots = await db.financeSnapshot.findMany({
        where: { ownerId },
        orderBy: { capturedAt: 'asc' },
        select: {
          id: true,
          capturedAt: true,
          note: true,
          balances: {
            orderBy: { accountId: 'asc' },
            select: { accountId: true, amountMinor: true },
          },
        },
      })
      return {
        accounts,
        snapshots: snapshots.map((row) => ({
          ...row,
          capturedAt: row.capturedAt.toISOString(),
          balances: row.balances.map((balance) => ({
            ...balance,
            amountMinor: Number(balance.amountMinor),
          })),
        })),
      }
    })
  }

  async saveAccount(ownerId: string, account: FinanceAccount): Promise<FinanceAccount> {
    try {
      return await this.session.forOwner(ownerId, (db) => {
        const { id, ...fields } = account
        const data = { ...fields, nameKey: account.name.normalize('NFKC').toLowerCase() }
        return db.financeAccount.upsert({
          where: { ownerId_id: { ownerId, id } },
          create: { ownerId, id, ...data },
          update: data,
          select: { id: true, name: true, archived: true },
        })
      })
    } catch (error) {
      return this.conflict(error, 'Finance account name already exists')
    }
  }

  async saveSnapshot(ownerId: string, snapshot: FinanceSnapshot): Promise<FinanceSnapshot> {
    try {
      return await this.session.forOwner(ownerId, async (db) => {
        const { id, balances, note } = snapshot
        const count = await db.financeAccount.count({
          where: { ownerId, id: { in: balances.map(({ accountId }) => accountId) } },
        })
        if (count !== balances.length) throw new NotFoundException('Finance account')
        const capturedAt = new Date(snapshot.capturedAt)
        await db.financeSnapshot.upsert({
          where: { ownerId_id: { ownerId, id } },
          create: { ownerId, id, capturedAt, note },
          update: { capturedAt, note },
        })
        await db.financeBalance.deleteMany({ where: { ownerId, snapshotId: id } })
        await db.financeBalance.createMany({
          data: balances.map(({ accountId, amountMinor }) => ({
            ownerId,
            snapshotId: id,
            accountId,
            amountMinor: BigInt(amountMinor),
          })),
        })
        return { ...snapshot, capturedAt: capturedAt.toISOString() }
      })
    } catch (error) {
      return this.conflict(error, 'Finance snapshot already exists for that moment')
    }
  }

  private conflict(error: unknown, message: string): never {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw new ConflictException(message)
    }
    throw error
  }
}
