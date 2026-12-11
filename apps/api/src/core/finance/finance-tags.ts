import { financeCatalogNameKey, type FinanceTagSelection } from '@amcore/shared'

import type { Prisma } from '../../generated/prisma/client.js'

export const operationTags = {
  select: { tag: { select: { id: true, name: true } } },
  orderBy: { tag: { nameKey: 'asc' } },
} satisfies Prisma.FinanceOperationTagFindManyArgs

export async function replaceOperationTags(
  db: Prisma.TransactionClient,
  ownerId: string,
  operationId: string,
  selections?: FinanceTagSelection[]
): Promise<void> {
  if (!selections) return

  const tagIds = new Set<string>()
  for (const selection of selections) {
    const tag =
      'id' in selection
        ? await db.financeTag.findUnique({ where: { ownerId_id: { ownerId, id: selection.id } } })
        : await db.financeTag.upsert({
            where: { ownerId_nameKey: { ownerId, nameKey: financeCatalogNameKey(selection.name) } },
            create: {
              ownerId,
              name: selection.name,
              nameKey: financeCatalogNameKey(selection.name),
            },
            update: {},
          })
    // An offline draft can refer to a tag deleted since the draft was saved.
    if (tag) tagIds.add(tag.id)
  }
  await db.financeOperationTag.deleteMany({ where: { ownerId, operationId } })
  if (tagIds.size)
    await db.financeOperationTag.createMany({
      data: [...tagIds].map((tagId) => ({ ownerId, operationId, tagId })),
    })
}
