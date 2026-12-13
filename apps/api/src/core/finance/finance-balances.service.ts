import { Injectable } from '@nestjs/common'

import type {
  AccountChange,
  AccountDirectory,
  FinanceAccount,
  FinanceAccountGroup,
  FinanceBalances,
  FinanceSnapshot,
} from '@amcore/shared'

import { ConflictException, NotFoundException } from '../../common/exceptions/index.js'
import { Prisma } from '../../generated/prisma/client.js'

import { lockFinanceCatalog } from './finance-catalog-rename.js'
import { changeDirectory, readDirectory } from './finance-directory.js'
import { FinanceSessionService } from './finance-session.service.js'

@Injectable()
export class FinanceBalancesService {
  constructor(private readonly session: FinanceSessionService) {}

  list(ownerId: string): Promise<FinanceBalances> {
    return this.session.forOwner(ownerId, async (db) => {
      const accounts = await db.financeAccount.findMany({
        where: { ownerId },
        orderBy: [{ archived: 'asc' }, { nameKey: 'asc' }],
        select: { id: true, name: true, archived: true, groupId: true },
      })
      const groups = await db.financeAccountGroup.findMany({
        where: { ownerId },
        orderBy: { nameKey: 'asc' },
        select: { id: true, name: true },
      })
      return { accounts, groups, snapshots: await readSnapshots(db, ownerId) }
    })
  }

  async directory(ownerId: string, command?: AccountChange): Promise<AccountDirectory> {
    try {
      return await this.session.forOwner(ownerId, async (db) => {
        await lockFinanceCatalog(db, ownerId)
        if (command) await changeDirectory(db, ownerId, command)
        return {
          ...(await readDirectory(db, ownerId)),
          snapshots: await readSnapshots(db, ownerId),
        }
      })
    } catch (error) {
      return this.conflict(error, 'Account or group name already in use')
    }
  }

  async saveAccount(ownerId: string, account: FinanceAccount): Promise<FinanceAccount> {
    try {
      return await this.session.forOwner(ownerId, async (db) => {
        await lockFinanceCatalog(db, ownerId)
        const { id, ...fields } = account
        if (
          fields.groupId &&
          !(await db.financeAccountGroup.findUnique({
            where: { ownerId_id: { ownerId, id: fields.groupId } },
            select: { id: true },
          }))
        )
          throw new NotFoundException('Finance account group')
        const data = { ...fields, nameKey: account.name.normalize('NFKC').toLowerCase() }
        return db.financeAccount.upsert({
          where: { ownerId_id: { ownerId, id } },
          create: { ownerId, id, ...data },
          update: data,
          select: { id: true, name: true, archived: true, groupId: true },
        })
      })
    } catch (error) {
      return this.conflict(error, 'Finance account name already exists')
    }
  }

  async saveGroup(ownerId: string, group: FinanceAccountGroup): Promise<FinanceAccountGroup> {
    try {
      return await this.session.forOwner(ownerId, async (db) => {
        await lockFinanceCatalog(db, ownerId)
        const { id, name } = group
        const data = { name, nameKey: name.normalize('NFKC').toLowerCase() }
        return db.financeAccountGroup.upsert({
          where: { ownerId_id: { ownerId, id } },
          create: { ownerId, id, ...data },
          update: data,
          select: { id: true, name: true },
        })
      })
    } catch (error) {
      return this.conflict(error, 'Finance account group name already exists')
    }
  }

  async saveSnapshot(ownerId: string, snapshot: FinanceSnapshot): Promise<FinanceSnapshot> {
    try {
      return await this.session.forOwner(ownerId, async (db) => {
        const { id, balances, note } = snapshot
        const accounts = await db.financeAccount.findMany({
          where: { ownerId, id: { in: balances.map(({ accountId }) => accountId) } },
          select: { id: true, groupId: true },
        })
        if (accounts.length !== balances.length) throw new NotFoundException('Finance account')
        const capturedAt = new Date(snapshot.capturedAt)
        await db.financeSnapshot.upsert({
          where: { ownerId_id: { ownerId, id } },
          create: { ownerId, id, capturedAt, note },
          update: { capturedAt, note },
        })
        const previous = await db.financeBalance.findMany({
          where: { ownerId, snapshotId: id },
          select: { accountId: true, groupId: true },
        })
        const groups = new Map(accounts.map(({ id, groupId }) => [id, groupId]))
        for (const { accountId, groupId } of previous) groups.set(accountId, groupId)
        const capturedBalances = balances.map(({ accountId, amountMinor }) => ({
          accountId,
          amountMinor,
          groupId: groups.get(accountId) ?? null,
        }))
        await db.financeBalance.deleteMany({ where: { ownerId, snapshotId: id } })
        await db.financeBalance.createMany({
          data: capturedBalances.map((balance) => ({
            ...balance,
            ownerId,
            snapshotId: id,
            amountMinor: BigInt(balance.amountMinor),
          })),
        })
        return { ...snapshot, capturedAt: capturedAt.toISOString(), balances: capturedBalances }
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

async function readSnapshots(
  db: Prisma.TransactionClient,
  ownerId: string
): Promise<FinanceSnapshot[]> {
  const snapshots = await db.financeSnapshot.findMany({
    where: { ownerId },
    orderBy: { capturedAt: 'asc' },
    select: {
      id: true,
      capturedAt: true,
      note: true,
      balances: {
        orderBy: { accountId: 'asc' },
        select: { accountId: true, amountMinor: true, groupId: true },
      },
    },
  })
  return snapshots.map((row) => ({
    ...row,
    capturedAt: row.capturedAt.toISOString(),
    balances: row.balances.map((balance) => ({
      ...balance,
      amountMinor: Number(balance.amountMinor),
    })),
  }))
}
