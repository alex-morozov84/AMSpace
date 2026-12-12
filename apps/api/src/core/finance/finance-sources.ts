import { HttpStatus } from '@nestjs/common'

import {
  FINANCE_CATALOG_DUPLICATE_NAME,
  FINANCE_SOURCE_CONFLICT,
  FINANCE_SOURCE_LINKED,
  financeCatalogNameKey,
  type FinanceOperationInput,
  type FinanceSource,
  type FinanceSourceCreate,
  type FinanceSourceDetail,
  type FinanceSourceEdit,
} from '@amcore/shared'

import {
  AppException,
  ConflictException,
  NotFoundException,
} from '../../common/exceptions/index.js'
import type { Prisma } from '../../generated/prisma/client.js'

type Db = Prisma.TransactionClient
export const sourceSummary = { id: true, name: true, archived: true, favorite: true } as const
const merchantSelect = { id: true, value: true } as const
export const sourceRef = { select: { id: true, name: true } } as const
export function linkedSourceConflict(): never {
  throw new AppException('Source link conflict', HttpStatus.CONFLICT, FINANCE_SOURCE_LINKED)
}
export async function resolveIncomeSource(
  db: Db,
  ownerId: string,
  input: FinanceOperationInput,
  operationId?: string
): Promise<string | null | undefined> {
  const choice = input.source
  if (input.kind === 'expense') {
    if (choice) throw new ConflictException('Only income can have a source')
    return null
  }
  if (!choice) return choice
  if ('id' in choice) {
    const row = await db.financeSource.findUnique({
      where: { ownerId_id: { ownerId, id: choice.id } },
      select: { archived: true },
    })
    if (row && !row.archived) return choice.id
    if (
      row &&
      operationId &&
      (await db.financeOperation.findFirst({
        where: { ownerId, id: operationId, sourceId: choice.id },
        select: { id: true },
      }))
    )
      return choice.id
  } else {
    const nameKey = financeCatalogNameKey(choice.name)
    const exists = await db.financeSource.findUnique({
      where: { ownerId_nameKey: { ownerId, nameKey } },
      select: { id: true },
    })
    if (!exists)
      return (
        await db.financeSource.create({
          data: { ownerId, name: choice.name, nameKey },
          select: { id: true },
        })
      ).id
  }
  throw new AppException(
    'Choose an active income source',
    HttpStatus.CONFLICT,
    FINANCE_SOURCE_CONFLICT
  )
}

export async function sourceDetail(
  db: Db,
  ownerId: string,
  id: string
): Promise<FinanceSourceDetail> {
  const row = await db.financeSource.findUnique({
    where: { ownerId_id: { ownerId, id } },
    select: {
      ...sourceSummary,
      contact: true,
      phone: true,
      telegram: true,
      email: true,
      note: true,
      merchant: { select: merchantSelect },
      _count: { select: { operations: true } },
    },
  })
  if (!row) throw new NotFoundException('Income source')
  const { merchant, _count, ...fields } = row
  return {
    ...fields,
    merchant: merchant ? { id: merchant.id, name: merchant.value } : null,
    operations: _count.operations,
  }
}

async function linkMerchant(
  db: Db,
  ownerId: string,
  sourceId: string,
  merchantId: string | null
): Promise<void> {
  await db.financeCatalogChoice.updateMany({
    where: { ownerId, sourceId },
    data: { sourceId: null },
  })
  if (!merchantId) return
  const { count } = await db.financeCatalogChoice.updateMany({
    where: {
      ownerId,
      id: merchantId,
      group: 'merchant',
      categoryKey: '',
      archived: false,
      sourceId: null,
    },
    data: { sourceId },
  })
  if (!count) linkedSourceConflict()
}

export async function writeSource(
  db: Db,
  ownerId: string,
  input: FinanceSourceCreate | FinanceSourceEdit,
  id?: string
): Promise<FinanceSource> {
  const where = id ? { ownerId_id: { ownerId, id } } : undefined
  const current = id ? await sourceDetail(db, ownerId, id) : undefined
  if (!('name' in input)) {
    if (!where || (current?.archived && 'favorite' in input))
      throw new ConflictException('Inactive source')
    return db.financeSource.update({ where, data: input, select: sourceSummary })
  }
  if (
    current?.archived ||
    (current &&
      (!('expectedName' in input) ||
        current.name !== input.expectedName ||
        current.merchant?.id !== (input.expectedMerchantId ?? undefined) ||
        (input.name !== current.name && current.operations !== input.expectedOperations)))
  )
    throw new ConflictException('Source changed')
  const { name, contact, phone, telegram, email, note, favorite, merchantId } = input
  const nameKey = financeCatalogNameKey(name)
  const existing = await db.financeSource.findUnique({
    where: { ownerId_nameKey: { ownerId, nameKey } },
    select: { id: true },
  })
  if (existing && existing.id !== id)
    throw new AppException('Duplicate source', HttpStatus.CONFLICT, FINANCE_CATALOG_DUPLICATE_NAME)
  const data = { name, nameKey, contact, phone, telegram, email, note, favorite }
  const row = where
    ? await db.financeSource.update({ where, data, select: sourceSummary })
    : await db.financeSource.create({ data: { ownerId, ...data }, select: sourceSummary })
  if ((current?.merchant?.id ?? null) !== merchantId)
    await linkMerchant(db, ownerId, row.id, merchantId)
  return row
}
