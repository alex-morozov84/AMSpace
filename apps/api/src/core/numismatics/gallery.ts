import { z } from 'zod'

import { type CoinGalleryQuery, type CoinPage, coinPageSchema } from '@amcore/shared'

import { BadRequestException } from '../../common/exceptions/index.js'
import type { Prisma } from '../../generated/prisma/client.js'

const anchor = z.strictObject({
  at: z.iso.datetime(),
  id: z.uuid(),
  order: z.enum(['recent', 'oldest']),
})
function boundary(query: CoinGalleryQuery): Prisma.CoinWhereInput {
  if (!query.cursor) return {}
  try {
    const { at, id, order } = anchor.parse(
      JSON.parse(Buffer.from(query.cursor, 'base64url').toString('utf8'))
    )
    if (order === query.order) {
      const createdAt = new Date(at)
      const op = order === 'recent' ? 'lt' : 'gt'
      return { OR: [{ createdAt: { [op]: createdAt } }, { createdAt, id: { [op]: id } }] }
    }
  } catch {
    /* Invalid tokens never silently restart the list. */
  }
  throw new BadRequestException('Invalid collection cursor')
}

function filters({ view, place, search, id }: CoinGalleryQuery): Prisma.CoinWhereInput {
  const original = view === 'initial'
  const current = { original, until: null }
  const where: Prisma.CoinWhereInput = { id }
  if (original) where.original = true
  if (view === 'unknown') where.original = null
  if (place !== 'all')
    where.placements = place === null ? { none: current } : { some: { ...current, placeId: place } }
  if (search) {
    const contains = search.replace(/[\\%_]/g, '\\$&')
    const text = { contains, mode: 'insensitive' as const }
    where.OR = [
      { title: text },
      { note: text },
      { contributor: text },
      { source: text },
      { condition: text },
    ]
    if (/^\d+$/.test(search) && Number(search) <= 2147483647)
      where.OR.push({ number: Number(search) })
  }
  return where
}

export async function gallery(
  db: Prisma.TransactionClient,
  ownerId: string,
  query: CoinGalleryQuery
): Promise<CoinPage> {
  const where = { ownerId, ...filters(query) }
  const direction = query.order === 'recent' ? 'desc' : 'asc'
  const rows = await db.coin.findMany({
    where: { AND: [where, boundary(query)] },
    orderBy: [{ createdAt: direction }, { id: direction }],
    take: 31,
    select: {
      id: true,
      number: true,
      title: true,
      createdAt: true,
      placements: { where: { original: query.view === 'initial', until: null } },
      batches: {
        where: { kind: 'new', command: { not: null } },
        take: 1,
        select: { photos: { where: { state: 'attached' }, orderBy: { ordinal: 'asc' }, take: 1 } },
      },
    },
  })
  const hasMore = rows.length > 30
  const data = rows.slice(0, 30).map(({ batches, placements, createdAt, ...coin }) => {
    const cover = batches[0]?.photos[0],
      location = placements[0]
    return {
      ...coin,
      createdAt: createdAt.toISOString(),
      location: location ?? null,
      cover: cover ? { ...cover, createdAt: cover.createdAt.toISOString() } : null,
    }
  })
  const last = data.at(-1)
  const nextCursor =
    hasMore && last
      ? Buffer.from(
          JSON.stringify({ at: last.createdAt, id: last.id, order: query.order })
        ).toString('base64url')
      : null
  return coinPageSchema.parse({
    data,
    hasMore,
    nextCursor,
    total: query.cursor ? undefined : await db.coin.count({ where }),
  })
}
