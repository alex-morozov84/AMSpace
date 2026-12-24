import {
  type FinanceCatalogEntry,
  financeCatalogNameKey,
  type FinanceCatalogRecent,
  type FinanceCatalogSearch,
  financeCatalogSearchKey,
  type FinanceCatalogSearchPage,
} from '@amcore/shared'

import { NotFoundException } from '../../common/exceptions/index.js'
import { Prisma } from '../../generated/prisma/client.js'

const pageSize = 30

export async function searchFinanceCatalog(
  db: Prisma.TransactionClient,
  ownerId: string,
  input: FinanceCatalogSearch
): Promise<FinanceCatalogSearchPage> {
  const opposite = input.kind === 'expense' ? 'merchant' : 'expense'
  const other = input.relatedTo
    ? await db.financeCatalogChoice.findFirst({
        where: { ownerId, id: input.relatedTo, group: opposite, categoryKey: '' },
        select: { nameKey: true },
      })
    : null
  if (input.relatedTo && !other) throw new NotFoundException('Finance catalog entry')

  const after = input.after
    ? await db.financeCatalogChoice.findFirst({
        where: { ownerId, id: input.after, group: input.kind, categoryKey: '' },
        select: { nameKey: true, id: true },
      })
    : null
  if (input.after && !after) throw new NotFoundException('Finance catalog cursor')

  const relatedKey =
    other?.nameKey ??
    (input.relatedCategory ? financeCatalogNameKey(input.relatedCategory) : undefined)
  const query = financeCatalogSearchKey(input.query ?? '')
  const linkCondition = !relatedKey
    ? Prisma.sql`FALSE`
    : input.kind === 'expense'
      ? Prisma.sql`link."categoryKey" = entry."nameKey" AND link."nameKey" = ${relatedKey}`
      : Prisma.sql`link."nameKey" = entry."nameKey" AND link."categoryKey" = ${relatedKey}`
  const groupCondition =
    input.groupId === 'ungrouped'
      ? Prisma.sql`AND entry."groupId" IS NULL`
      : input.groupId
        ? Prisma.sql`AND entry."groupId" = ${input.groupId}::uuid`
        : Prisma.empty
  const filterLinks =
    input.links === 'linked'
      ? Prisma.sql`AND link."id" IS NOT NULL AND NOT link."unlinked"`
      : input.links === 'available'
        ? Prisma.sql`AND (link."id" IS NULL OR link."unlinked")`
        : Prisma.empty
  const position = after
    ? Prisma.sql`AND (entry."nameKey", entry."id") > (${after.nameKey}, ${after.id}::uuid)`
    : Prisma.empty
  const favoriteOrder = input.quick ? Prisma.sql`"favorite" DESC,` : Prisma.empty
  const rows = await db.$queryRaw<FinanceCatalogEntry[]>`
    SELECT entry."id", entry."value" AS "name", entry."groupId", entry."archived",
      (link."id" IS NOT NULL AND NOT link."unlinked") AS "linked",
      CASE WHEN ${Boolean(relatedKey)} THEN COALESCE(link."favorite" AND NOT link."unlinked", false)
        ELSE entry."favorite" END AS "favorite"
    FROM "finance"."catalog_choices" AS entry
    LEFT JOIN "finance"."catalog_choices" AS link
      ON link."ownerId" = entry."ownerId" AND link."group" = 'merchant' AND ${linkCondition}
    LEFT JOIN "finance"."category_groups" AS grp
      ON grp."ownerId" = entry."ownerId" AND grp."id" = entry."groupId"
    WHERE entry."ownerId" = ${ownerId}
      AND entry."group" = ${input.kind}::"finance"."FinanceCatalogGroup"
      AND entry."categoryKey" = ''
      ${input.archived === 'all' ? Prisma.empty : Prisma.sql`AND entry."archived" = ${input.archived === 'true'}`}
      AND (${query} = '' OR strpos(replace(entry."nameKey", 'ё', 'е'), ${query}) > 0
        OR strpos(replace(COALESCE(grp."nameKey", ''), 'ё', 'е'), ${query}) > 0)
      ${groupCondition} ${filterLinks} ${position}
    ORDER BY ${favoriteOrder} entry."nameKey", entry."id"
    LIMIT ${pageSize + 1}
  `
  const items = rows.slice(0, pageSize)
  return { items, next: !input.quick && rows.length > pageSize ? items.at(-1)!.id : null }
}

export async function recentFinanceCatalog(
  db: Prisma.TransactionClient,
  ownerId: string
): Promise<FinanceCatalogRecent> {
  async function recent(kind: 'expense' | 'merchant', field: Prisma.Sql): Promise<string[]> {
    const rows = await db.$queryRaw<{ value: string }[]>`
      SELECT entry."value"
      FROM "finance"."operations" AS operation
      JOIN "finance"."catalog_choices" AS entry
        ON entry."ownerId" = operation."ownerId"
        AND entry."group" = ${kind}::"finance"."FinanceCatalogGroup"
        AND entry."categoryKey" = ''
        AND NOT entry."archived"
        AND entry."nameKey" = lower(normalize(${field}))
      WHERE operation."ownerId" = ${ownerId}
        AND operation."kind" = 'expense'
      GROUP BY entry."nameKey", entry."value"
      ORDER BY max(operation."occurredAt") DESC, entry."nameKey"
      LIMIT 8
    `
    return rows.map(({ value }) => value)
  }
  return {
    expense: await recent('expense', Prisma.sql`operation."category"`),
    merchant: await recent('merchant', Prisma.sql`operation."merchant"`),
  }
}
