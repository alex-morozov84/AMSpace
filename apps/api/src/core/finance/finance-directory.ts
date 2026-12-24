import { createHash } from 'node:crypto'

import { ServiceUnavailableException } from '@nestjs/common'

import { type AccountChange, type AccountDirectory, managedAccountSchema } from '@amcore/shared'

import { ConflictException, NotFoundException } from '../../common/exceptions/index.js'
import { Prisma } from '../../generated/prisma/client.js'

type Db = Prisma.TransactionClient

// A running local preview can receive source updates before regenerating Prisma.
const supportsFreeMoney = Object.hasOwn(Prisma.FinanceAccountScalarFieldEnum, 'freeMoneyOverride')

export async function readDirectory(
  db: Db,
  ownerId: string
): Promise<Omit<AccountDirectory, 'snapshots'>> {
  const ordered = await db.financeAccountGroup.findMany({
    where: { ownerId },
    orderBy: [{ position: 'asc' }, { nameKey: 'asc' }, { id: 'asc' }],
    select: { id: true, name: true, position: true },
  })
  // Zero is the movable "without group" separator. No synthetic group or owner row.
  const ungroupedAt = ordered.filter((group) => group.position <= 0).length
  const groups = ordered.map(({ id, name }) => ({ id, name }))
  const order = new Map<string | null, number>()
  const ids: (string | null)[] = groups.map((group) => group.id)
  ids.splice(ungroupedAt, 0, null)
  ids.forEach((id, index) => order.set(id, index))
  const records = await db.financeAccount.findMany({
    where: { ownerId },
    orderBy: [{ position: 'asc' }, { nameKey: 'asc' }, { id: 'asc' }],
    select: {
      id: true,
      name: true,
      groupId: true,
      archived: true,
      details: true,
      accountType: true,
      favorite: true,
      includeInTotal: true,
      ...(supportsFreeMoney && { freeMoneyOverride: true }),
      allowExpense: true,
      allowIncome: true,
    },
  })
  const accounts = records
    .sort((a, b) => order.get(a.groupId)! - order.get(b.groupId)!)
    .map((row) => managedAccountSchema.parse(row))
  const data = { groups, ungroupedAt, accounts }
  const revision = createHash('sha256').update(JSON.stringify(data)).digest('hex')
  return { ...data, revision }
}

function verifyOrder(actual: (string | null)[], expected: (string | null)[]): void {
  const set = new Set(actual)
  if (
    actual.length !== expected.length ||
    set.size !== expected.length ||
    expected.some((id) => !set.has(id))
  )
    throw new ConflictException('Account order is out of date')
}

async function reorder(
  db: Db,
  ownerId: string,
  order: { groups: (string | null)[]; accounts: string[] },
  current: Omit<AccountDirectory, 'snapshots'>
): Promise<void> {
  verifyOrder(order.groups, [null, ...current.groups.map((group) => group.id)])
  verifyOrder(
    order.accounts,
    current.accounts.filter((item) => !item.archived).map((item) => item.id)
  )
  const pivot = order.groups.indexOf(null)
  for (const [index, id] of order.groups.entries()) {
    if (id)
      await db.financeAccountGroup.update({
        where: { ownerId_id: { ownerId, id } },
        data: { position: index - pivot },
      })
  }
  for (const [position, id] of order.accounts.entries()) {
    await db.financeAccount.update({ where: { ownerId_id: { ownerId, id } }, data: { position } })
  }
}

export async function changeDirectory(
  db: Db,
  ownerId: string,
  { revision, change }: AccountChange
): Promise<void> {
  const current = await readDirectory(db, ownerId)
  if (current.revision !== revision) throw new ConflictException('Account directory has changed')
  if ('groups' in change) return reorder(db, ownerId, change, current)
  if ('group' in change) {
    const { id, name } = change.group
    const data = { name, nameKey: name.normalize('NFKC').toLowerCase() }
    await db.financeAccountGroup.upsert({
      where: { ownerId_id: { ownerId, id } },
      create: { ownerId, id, ...data },
      update: data,
    })
    return
  }
  const { id, groupId, freeMoneyOverride, ...account } = change.account
  if (!supportsFreeMoney && freeMoneyOverride != null)
    throw new ServiceUnavailableException(
      'Available funds settings require the account schema update'
    )

  if (groupId && !current.groups.some((group) => group.id === groupId))
    throw new NotFoundException('Finance account group')
  const data = {
    ...account,
    ...(supportsFreeMoney && { freeMoneyOverride }),
    groupId: groupId ?? null,
    nameKey: account.name.normalize('NFKC').toLowerCase(),
  }
  await db.financeAccount.upsert({
    where: { ownerId_id: { ownerId, id } },
    create: { ownerId, id, ...data },
    update: data,
  })
}
