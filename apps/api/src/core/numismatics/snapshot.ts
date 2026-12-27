import {
  archiveSchema,
  type CoinArchiveView,
  coinDetailSchema,
  type CoinView,
} from '@amcore/shared'

import type { Prisma } from '../../generated/prisma/client.js'

import { missing } from './archive.js'
type Db = Prisma.TransactionClient
const photos = {
  where: { state: { in: ['ready', 'attached', 'pending'] } },
  orderBy: [{ ordinal: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }],
} satisfies Prisma.CoinPhotoFindManyArgs

function picture<T extends { createdAt: Date }>(
  p: T
): Omit<T, 'createdAt'> & { createdAt: string } {
  return { ...p, createdAt: p.createdAt.toISOString() }
}
export async function snapshot(db: Db, ownerId: string): Promise<CoinArchiveView> {
  const places = await db.coinPlace.findMany({
    where: { ownerId },
    orderBy: { name: 'asc' },
    include: {
      batches: {
        where: { kind: 'place', command: { not: null } },
        orderBy: { createdAt: 'asc' },
        select: { photos },
      },
    },
  })
  const drafts = await db.coinBatch.findMany({
    where: {
      ownerId,
      command: null,
      photos: { some: { state: { in: ['pending', 'ready'] } } },
    },
    orderBy: { createdAt: 'asc' },
    include: { photos, coin: { select: { number: true } } },
  })
  return archiveSchema.parse({
    exists: true,
    places: places.map((p) => ({ ...p, photos: p.batches.flatMap((b) => b.photos.map(picture)) })),
    drafts: drafts.map((d) => ({ ...d, number: d.coin?.number, photos: d.photos.map(picture) })),
  })
}
export async function detail(db: Db, ownerId: string, id: string): Promise<CoinView> {
  const c = await db.coin.findUnique({
    where: { ownerId_id: { ownerId, id } },
    include: {
      placements: { orderBy: { id: 'desc' } },
      corrections: { orderBy: { id: 'desc' } },
      batches: {
        where: { command: { not: null } },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        select: { photos },
      },
    },
  })
  if (!c) missing()
  return coinDetailSchema.parse({
    ...picture(c),
    placements: c.placements.map((p) => ({
      ...p,
      since: p.since.toISOString(),
      until: p.until?.toISOString() ?? null,
    })),
    corrections: c.corrections.map((r) => ({ ...r, at: r.at.toISOString() })),
    photos: c.batches.flatMap((b) => b.photos.map(picture)),
  })
}
