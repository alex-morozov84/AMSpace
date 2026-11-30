import { Injectable } from '@nestjs/common'

import type { FinanceCatalog, FinanceCatalogChoice, FinanceOperationInput } from '@amcore/shared'

import type { Prisma } from '../../generated/prisma/client.js'

import { FinanceSessionService } from './finance-session.service.js'

const nameKey = (value: string): string => value.normalize('NFC').toLowerCase()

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
}

@Injectable()
export class FinanceCatalogService {
  constructor(private readonly session: FinanceSessionService) {}

  list(ownerId: string): Promise<FinanceCatalog> {
    return this.session.forOwner(ownerId, async (db) => ({
      items: await db.financeCatalogChoice.findMany({
        where: { ownerId },
        select: { group: true, value: true, favorite: true },
        orderBy: [{ group: 'asc' }, { nameKey: 'asc' }],
      }),
    }))
  }

  saveFavorite(ownerId: string, choice: FinanceCatalogChoice): Promise<FinanceCatalogChoice> {
    const key = nameKey(choice.value)
    return this.session.forOwner(ownerId, (db) =>
      db.financeCatalogChoice.upsert({
        where: { ownerId_group_nameKey: { ownerId, group: choice.group, nameKey: key } },
        create: { ownerId, nameKey: key, ...choice },
        update: { favorite: choice.favorite },
        select: { group: true, value: true, favorite: true },
      })
    )
  }
}
