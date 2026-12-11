import { Injectable } from '@nestjs/common'

import {
  type FinanceCatalog,
  type FinanceCatalogChoice,
  financeCatalogNameKey,
  type FinanceCatalogRename,
  type FinanceCatalogRenameCommand,
  type FinanceCatalogRenameImpact,
  type FinanceOperationInput,
} from '@amcore/shared'

import { ConflictException } from '../../common/exceptions/index.js'
import type { Prisma } from '../../generated/prisma/client.js'

import {
  applyCatalogRename,
  inspectCatalogRename,
  lockFinanceCatalog,
} from './finance-catalog-rename.js'
import { FinanceSessionService } from './finance-session.service.js'

const nameKey = financeCatalogNameKey
const selection = { group: true, value: true, category: true, favorite: true } as const

function asChoice(row: FinanceCatalogChoice): FinanceCatalogChoice {
  return { ...row, category: row.category || undefined }
}

export async function registerOperationChoices(
  db: Prisma.TransactionClient,
  ownerId: string,
  input: FinanceOperationInput
): Promise<void> {
  const values = [
    { group: input.kind, value: input.catalogCategory ? input.category : null },
    { group: 'merchant' as const, value: input.catalogMerchant ? input.merchant : null },
  ]
  const choices = values.flatMap(({ group, value }) =>
    value ? [{ ownerId, group, value, nameKey: nameKey(value) }] : []
  )
  if (choices.length)
    await db.financeCatalogChoice.createMany({ data: choices, skipDuplicates: true })
  if (
    input.attachMerchant === false ||
    input.kind !== 'expense' ||
    !input.category ||
    !input.merchant
  )
    return

  const identity = { ownerId, group: 'merchant' as const, nameKey: nameKey(input.merchant) }
  const place = await db.financeCatalogChoice.findUnique({
    where: { ownerId_group_categoryKey_nameKey: { ...identity, categoryKey: '' } },
    select: { value: true, archived: true },
  })
  if (!place || place.archived) return
  const categoryKey = nameKey(input.category)
  const category = await db.financeCatalogChoice.findUnique({
    where: {
      ownerId_group_categoryKey_nameKey: {
        ownerId,
        group: 'expense',
        categoryKey: '',
        nameKey: categoryKey,
      },
    },
    select: { archived: true },
  })
  if (category?.archived) return
  if (!category)
    await db.financeCatalogChoice.createMany({
      data: { ownerId, group: 'expense', value: input.category, nameKey: categoryKey },
      skipDuplicates: true,
    })
  if (input.attachMerchant) {
    await db.financeCatalogChoice.upsert({
      where: { ownerId_group_categoryKey_nameKey: { ...identity, categoryKey } },
      create: { ...identity, categoryKey, value: place.value, category: input.category },
      update: { unlinked: false },
    })
    return
  }
  await db.financeCatalogChoice.createMany({
    data: {
      ...identity,
      value: place.value,
      category: input.category,
      categoryKey,
    },
    skipDuplicates: true,
  })
}

@Injectable()
export class FinanceCatalogService {
  constructor(private readonly session: FinanceSessionService) {}

  list(ownerId: string): Promise<FinanceCatalog> {
    return this.session.forOwner(ownerId, async (db) => {
      const archived = await db.financeCatalogChoice.findMany({
        where: { ownerId, archived: true, categoryKey: '' },
        select: { group: true, nameKey: true },
      })
      const rows = await db.financeCatalogChoice.findMany({
        where: {
          ownerId,
          archived: false,
          unlinked: false,
          NOT: [
            {
              group: 'merchant',
              nameKey: {
                in: archived
                  .filter(({ group }) => group === 'merchant')
                  .map(({ nameKey }) => nameKey),
              },
            },
            {
              group: 'merchant',
              categoryKey: {
                in: archived
                  .filter(({ group }) => group === 'expense')
                  .map(({ nameKey }) => nameKey),
              },
            },
          ],
        },
        select: selection,
        orderBy: [{ group: 'asc' }, { categoryKey: 'asc' }, { nameKey: 'asc' }],
      })
      return { items: rows.map(asChoice) }
    })
  }

  inspectRename(ownerId: string, input: FinanceCatalogRename): Promise<FinanceCatalogRenameImpact> {
    return this.session.forOwner(ownerId, (db) => inspectCatalogRename(db, ownerId, input))
  }

  rename(ownerId: string, input: FinanceCatalogRenameCommand): Promise<FinanceCatalogRenameImpact> {
    return this.session.forOwner(ownerId, (db) => applyCatalogRename(db, ownerId, input))
  }

  saveFavorite(ownerId: string, choice: FinanceCatalogChoice): Promise<FinanceCatalogChoice> {
    const category = choice.category ?? ''
    const identity = { ownerId, group: choice.group, nameKey: nameKey(choice.value) }
    return this.session.forOwner(ownerId, async (db) => {
      await lockFinanceCatalog(db, ownerId)
      const categoryKey = nameKey(category)
      const current = await db.financeCatalogChoice.findMany({
        where: {
          ownerId,
          OR: [
            { ...identity, categoryKey: '' },
            { ...identity, categoryKey },
            ...(category
              ? [{ group: 'expense' as const, categoryKey: '', nameKey: categoryKey }]
              : []),
          ],
        },
        select: { archived: true, unlinked: true },
      })
      if (current.some(({ archived, unlinked }) => archived || unlinked)) {
        throw new ConflictException('Finance catalog entry is archived or unlinked')
      }
      let value = choice.value
      if (category) {
        await db.financeCatalogChoice.createMany({
          data: { ownerId, group: 'expense', value: category, nameKey: categoryKey },
          skipDuplicates: true,
        })
        const globalKey = { ...identity, categoryKey: '' }
        await db.financeCatalogChoice.createMany({
          data: { ...globalKey, value },
          skipDuplicates: true,
        })
        const place = await db.financeCatalogChoice.findUniqueOrThrow({
          where: { ownerId_group_categoryKey_nameKey: globalKey },
          select: { value: true },
        })
        value = place.value
      }
      return asChoice(
        await db.financeCatalogChoice.upsert({
          where: { ownerId_group_categoryKey_nameKey: { ...identity, categoryKey } },
          create: { ...identity, category, categoryKey, value, favorite: choice.favorite },
          update: { favorite: choice.favorite },
          select: selection,
        })
      )
    })
  }
}
