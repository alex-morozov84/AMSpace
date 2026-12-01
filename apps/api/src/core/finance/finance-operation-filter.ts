import type { FinanceOperationFilters } from '@amcore/shared'

import type { Prisma } from '../../generated/prisma/client.js'

export function operationFilter(
  ownerId: string,
  query: FinanceOperationFilters
): Prisma.FinanceOperationWhereInput {
  const categories = typeof query.category === 'string' ? [query.category] : query.category
  return {
    ownerId,
    kind: query.kind,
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
