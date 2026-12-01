import {
  financeCatalogNameKey,
  type FinanceCatalogRename,
  type FinanceCatalogRenameCommand,
  type FinanceCatalogRenameImpact,
} from '@amcore/shared'

import { ConflictException, NotFoundException } from '../../common/exceptions/index.js'
import { Prisma } from '../../generated/prisma/client.js'

export async function lockFinanceCatalog(
  db: Prisma.TransactionClient,
  ownerId: string
): Promise<void> {
  await db.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${'finance-catalog:' + ownerId}, 0))`
}

type RenamePlan = {
  source: Prisma.FinanceCatalogChoiceGetPayload<object>
  fromKey: string
  toKey: string
  field: Prisma.Sql
  condition: Prisma.Sql
  impact: FinanceCatalogRenameImpact
}

async function renamePlan(
  db: Prisma.TransactionClient,
  ownerId: string,
  input: FinanceCatalogRename
): Promise<RenamePlan> {
  const { group, from, to } = input
  const fromKey = financeCatalogNameKey(from)
  const toKey = financeCatalogNameKey(to)
  const global = { ownerId, group, categoryKey: '' }
  const matches = await db.financeCatalogChoice.findMany({
    where: { ...global, nameKey: { in: [fromKey, toKey] } },
  })
  const source = matches.find((entry) => entry.nameKey === fromKey)
  if (!source) throw new NotFoundException('Finance catalog entry')
  const target = matches.find((entry) => entry.nameKey === toKey && entry !== source)
  const field = group === 'merchant' ? Prisma.sql`"merchant"` : Prisma.sql`"category"`
  const kind = group === 'merchant' ? Prisma.empty : Prisma.sql`AND "kind"::text = ${group}`
  const condition = Prisma.sql`"ownerId" = ${ownerId} AND lower(normalize(${field})) = ${fromKey} ${kind}`
  const [count] = await db.$queryRaw<{ count: number }[]>`
    SELECT count(*)::int AS count FROM "finance"."operations" WHERE ${condition}`
  return {
    source,
    fromKey,
    toKey,
    field,
    condition,
    impact: { operations: count!.count, destination: target?.value ?? to, merge: Boolean(target) },
  }
}

export async function inspectCatalogRename(
  db: Prisma.TransactionClient,
  ownerId: string,
  input: FinanceCatalogRename
): Promise<FinanceCatalogRenameImpact> {
  return (await renamePlan(db, ownerId, input)).impact
}

export async function applyCatalogRename(
  db: Prisma.TransactionClient,
  ownerId: string,
  input: FinanceCatalogRenameCommand
): Promise<FinanceCatalogRenameImpact> {
  await lockFinanceCatalog(db, ownerId)
  const { source, fromKey, toKey, field, condition, impact } = await renamePlan(db, ownerId, input)
  if (
    impact.operations !== input.expected.operations ||
    impact.destination !== input.expected.destination ||
    impact.merge !== input.expected.merge
  ) {
    throw new ConflictException('Finance catalog changed')
  }
  await db.$executeRaw`UPDATE "finance"."operations" SET ${field} = ${impact.destination} WHERE ${condition}`
  const related =
    input.group === 'income'
      ? []
      : await db.financeCatalogChoice.findMany({
          where:
            input.group === 'expense'
              ? { ownerId, group: 'merchant', categoryKey: fromKey }
              : { ownerId, group: 'merchant', nameKey: fromKey, NOT: { categoryKey: '' } },
        })
  for (const entry of [source, ...related]) {
    const next =
      entry === source || input.group === 'merchant'
        ? { ...entry, nameKey: toKey, value: impact.destination }
        : { ...entry, categoryKey: toKey, category: impact.destination }
    const key = {
      ownerId,
      group: entry.group,
      categoryKey: entry.categoryKey,
      nameKey: entry.nameKey,
    }
    const nextKey = { ...key, categoryKey: next.categoryKey, nameKey: next.nameKey }
    await db.financeCatalogChoice.upsert({
      where: { ownerId_group_categoryKey_nameKey: nextKey },
      create: next,
      update: {
        value: next.value,
        category: next.category,
        favorite: entry.favorite || undefined,
      },
    })
    if (fromKey !== toKey)
      await db.financeCatalogChoice.delete({ where: { ownerId_group_categoryKey_nameKey: key } })
  }
  return impact
}
