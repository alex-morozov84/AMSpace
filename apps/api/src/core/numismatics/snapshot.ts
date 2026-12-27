import { archiveSchema, type CoinArchiveView } from '@amcore/shared'

import type { Prisma } from '../../generated/prisma/client.js'
type Db = Prisma.TransactionClient
export async function snapshot(db: Db, ownerId: string): Promise<CoinArchiveView> {
  const where = { ownerId }
  const places = await db.coinPlace.findMany({ where, orderBy: { name: 'asc' } })
  const coins = await db.coin.findMany({
    where,
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    include: { placements: { orderBy: { id: 'desc' } }, corrections: { orderBy: { id: 'desc' } } },
  })
  const batches = await db.coinBatch.findMany({
    where,
    orderBy: { createdAt: 'asc' },
    include: {
      photos: {
        where: { state: { in: ['ready', 'attached', 'pending'] } },
        orderBy: [{ ordinal: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }],
      },
    },
  })
  const rows = batches.map((b) => ({
    ...b,
    photos: b.photos.map((p) => ({ ...p, createdAt: p.createdAt.toISOString() })),
  }))
  const pictures = new Map<string, (typeof rows)[number]['photos']>()
  for (const row of rows) {
    if (!row.command) continue
    const key = row.kind === 'place' ? 'place/' + row.placeId : 'coin/' + row.coinId
    const list = pictures.get(key) ?? []
    list.push(...row.photos)
    pictures.set(key, list)
  }
  return archiveSchema.parse({
    exists: true,
    places: places.map((p) => ({
      ...p,
      photos: pictures.get('place/' + p.id) ?? [],
    })),
    drafts: rows.filter((b) => !b.command),
    coins: coins.map((c) => ({
      ...c,
      createdAt: c.createdAt.toISOString(),
      placements: c.placements.map((p) => ({
        ...p,
        since: p.since.toISOString(),
        until: p.until?.toISOString() ?? null,
      })),
      corrections: c.corrections.map((r) => ({ ...r, at: r.at.toISOString() })),
      photos: pictures.get('coin/' + c.id) ?? [],
    })),
  })
}
