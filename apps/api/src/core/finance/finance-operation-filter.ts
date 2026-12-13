import type { FinanceOperationFilters } from '@amcore/shared'

import type { Prisma } from '../../generated/prisma/client.js'

export function operationFilter(
  ownerId: string,
  query: FinanceOperationFilters
): Prisma.FinanceOperationWhereInput {
  const categories = typeof query.category === 'string' ? [query.category] : query.category
  const tags = typeof query.tag === 'string' ? [query.tag] : query.tag
  const text = query.query?.replace(/[\\%_]/g, '\\$&')
  const contains = text ? { contains: text, mode: 'insensitive' as const } : undefined
  return {
    AND: [
      ...(query.reconciliation
        ? [{ OR: [{ accountId: null }, { account: { includeInTotal: true } }] }]
        : []),
      ...(contains
        ? [
            {
              OR: [
                { merchant: contains },
                { source: { name: contains } },
                { description: contains },
                { note: contains },
                { category: contains },
              ],
            },
          ]
        : []),
    ],
    ownerId,
    kind: query.kind,
    tags: tags ? { some: { ownerId, tagId: { in: tags } } } : undefined,
    accountId: query.accountId,
    tripId:
      query.tripId ??
      (query.tripScope === 'with'
        ? { not: null }
        : query.tripScope === 'without'
          ? null
          : undefined),
    occurredAt: {
      gt: query.after ? new Date(query.after) : undefined,
      lte: query.through ? new Date(query.through) : undefined,
    },
    OR:
      query.review || categories
        ? [
            ...(query.review ? [{ needsReview: true }] : []),
            ...(categories ? [{ category: { in: categories }, needsReview: false }] : []),
          ]
        : undefined,
  }
}
