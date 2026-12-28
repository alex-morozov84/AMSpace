import { z } from 'zod'

import {
  type CoinFilters,
  coinFiltersSchema,
  type CoinGalleryQuery,
  type CoinPage,
  coinPageSchema,
} from '@amcore/shared'

import { BadRequestException } from '../../common/exceptions/index.js'
import { Prisma } from '../../generated/prisma/client.js'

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

function selected(value: string | string[] | undefined): string | { in: string[] } | undefined {
  if (!Array.isArray(value)) return value
  return value.length ? { in: value } : undefined
}

function searchTerms(search: string): string[] {
  const instance = /^(?:(?:монета|coin)\s+)?(?:№|no\.)\s*(\d+)$/iu.exec(search)
  return instance
    ? [`№${instance[1]}`]
    : search.replace(/(?:№|\bno\.)\s*(?=\d)/giu, '№').split(/\s+/)
}

function filters(
  {
    view,
    place,
    search,
    country,
    year,
    denomination,
    initialPath,
    locations,
    origins,
  }: CoinGalleryQuery,
  paths: string[][]
): Prisma.CoinWhereInput {
  const original = view === 'initial'
  const current = {
    original,
    until: null,
    ...(original && initialPath && place ? { path: { equals: initialPath } } : {}),
  }
  const conditions: Prisma.CoinWhereInput[] = []
  const where: Prisma.CoinWhereInput = {
    country: selected(country),
    year: selected(year),
    denomination: selected(denomination),
  }
  if (origins?.length)
    conditions.push({
      OR: origins.map((value) => ({ original: value === 'unknown' ? null : value === 'initial' })),
    })
  if (locations?.length)
    conditions.push({
      OR: locations.map(({ placeId, path }) => ({
        placements:
          placeId === null
            ? { none: { original, until: null } }
            : {
                some: {
                  original,
                  until: null,
                  placeId,
                  ...(original && path ? { path: { equals: path } } : {}),
                },
              },
      })),
    })
  if (original) where.original = true
  if (view === 'later') where.original = false
  if (view === 'unknown') where.original = null
  if (place !== 'all')
    where.placements = place === null ? { none: current } : { some: { ...current, placeId: place } }
  if (search)
    conditions.push(
      ...searchTerms(search).map((term) => {
        const contains = term.replace(/[\\%_]/g, '\\$&')
        const text = { contains, mode: 'insensitive' as const }
        const OR: Prisma.CoinWhereInput[] = [
          { title: text },
          { series: text },
          { metal: text },
          { mint: text },
          { mintMark: { equals: contains, mode: 'insensitive' } },
          { edgeType: text },
          { description: text },
          { country: text },
          { denomination: text },
          { year: text },
          { note: text },
          { contributor: text },
          { source: text },
          { condition: text },
          ...(original
            ? paths
                .filter((path) =>
                  path.some((name) => name.toLowerCase().includes(term.toLowerCase()))
                )
                .map((path) => ({ placements: { some: { ...current, path: { equals: path } } } }))
            : [{ placements: { some: { ...current, place: { name: text } } } }]),
        ]
        const n = term.replace(/^№/, '')
        if (/^\d+$/.test(n) && Number(n) <= 2147483647) OR.push({ number: Number(n) })
        return { OR }
      })
    )
  if (conditions.length) where.AND = conditions
  return where
}

export async function gallery(
  db: Prisma.TransactionClient,
  ownerId: string,
  query: CoinGalleryQuery
): Promise<CoinPage> {
  const paths =
    query.view === 'initial' && query.search
      ? await db.coinPlacement.groupBy({
          by: ['path'],
          where: { ownerId, original: true, until: null },
        })
      : []
  const where = {
    ownerId,
    ...filters(
      query,
      paths.map((p) => p.path)
    ),
  }
  const direction = query.order === 'recent' ? 'desc' : 'asc'
  const rows = await db.coin.findMany({
    // A targeted refresh narrows the rows, never the filter-wide count.
    where: { id: query.id, AND: [where, boundary(query)] },
    orderBy: [{ createdAt: direction }, { id: direction }],
    take: 31,
    select: {
      id: true,
      number: true,
      title: true,
      country: true,
      year: true,
      denomination: true,
      original: true,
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
  const page = rows.slice(0, 30)
  const sides = await gallerySides(
    db,
    ownerId,
    page.map((c) => c.id)
  )
  const data = page.map(({ batches, placements, createdAt, ...coin }) => {
    const cover = batches[0]?.photos[0],
      location = placements[0]
    return {
      ...coin,
      createdAt: createdAt.toISOString(),
      location: location ?? null,
      front: sides.get(coin.id + 'front') ?? null,
      back: sides.get(coin.id + 'back') ?? null,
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

// Limit results to two attached faces per visible item, including later additions.
type Face = {
  coinId: string
  id: string
  role: string
  state: string
  preview: boolean
  createdAt: Date
}
async function gallerySides(
  db: Prisma.TransactionClient,
  owner: string,
  ids: string[]
): Promise<Map<string, Omit<Face, 'createdAt'> & { createdAt: string }>> {
  const rows = ids.length
    ? await db.$queryRaw<Face[]>`
 SELECT DISTINCT ON (b."coinId",p.role) b."coinId",p.id,p.role,p.state,p.preview,p."createdAt"
 FROM numismatics."CoinBatch" b JOIN numismatics."CoinPhoto" p
 ON p."ownerId"=b."ownerId" AND p."batchId"=b.id
 WHERE b."ownerId"=${owner} AND b."coinId" IN (${Prisma.join(ids.map((id) => Prisma.sql`${id}::uuid`))})
 AND b.command IS NOT NULL AND p.state='attached' AND p.role IN ('front','back')
 ORDER BY b."coinId",p.role,b."createdAt",b.id,p.ordinal,p.id`
    : []
  return new Map(
    rows.map((p) => [p.coinId + p.role, { ...p, createdAt: p.createdAt.toISOString() }])
  )
}
export async function filterOptions(
  db: Prisma.TransactionClient,
  ownerId: string
): Promise<CoinFilters> {
  const where = { ownerId }
  const country = await db.coin.groupBy({ by: ['country'], where })
  const year = await db.coin.groupBy({ by: ['year'], where })
  const denomination = await db.coin.groupBy({ by: ['denomination'], where })
  const initial = await db.coinPlacement.groupBy({
    by: ['placeId', 'path'],
    where: { ownerId, original: true, until: null, coin: { original: true } },
  })
  return coinFiltersSchema.parse({
    country: country.map((c) => c.country).filter(Boolean),
    year: year.map((c) => c.year).filter(Boolean),
    denomination: denomination.map((c) => c.denomination).filter(Boolean),
    initial,
  })
}
