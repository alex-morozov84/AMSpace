import { createHash } from 'node:crypto'

import { type CoinCommand } from '@amcore/shared'

import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '../../common/exceptions/index.js'
import type { Prisma } from '../../generated/prisma/client.js'

type Db = Prisma.TransactionClient
export function conflict(): never {
  throw new ConflictException('Archive changed')
}
export function missing(): never {
  throw new NotFoundException('Archive item')
}

async function pathFor(
  db: Db,
  ownerId: string,
  id: string | null,
  exclude?: string
): Promise<string[]> {
  const names: string[] = []
  const seen = new Set([exclude])
  while (id) {
    if (seen.has(id)) throw new BadRequestException('Circular place')
    seen.add(id)
    const row: { name: string; parentId: string | null } | null = await db.coinPlace.findUnique({
      where: { ownerId_id: { ownerId, id } },
    })
    if (!row) missing()
    names.unshift(row.name)
    id = row.parentId
  }
  return names
}

async function placement(
  db: Db,
  ownerId: string,
  coinId: string,
  original: boolean,
  placeId: string | null,
  position: string
): Promise<{ placeId: string | null; position: string; path: string[] }> {
  const key = { ownerId, coinId, original }
  await db.coinPlacement.updateMany({ where: { ...key, until: null }, data: { until: new Date() } })
  const path = await pathFor(db, ownerId, placeId)
  if (placeId) await db.coinPlacement.create({ data: { ...key, placeId, position, path } })
  return { placeId, position: placeId ? position : '', path }
}

export async function apply(
  db: Db,
  ownerId: string,
  input: Exclude<CoinCommand, { action: 'create' }>
): Promise<void> {
  const { id } = input
  const where = { ownerId_id: { ownerId, id } }
  if (input.action === 'place') {
    const { name, kind, parentId } = input
    await pathFor(db, ownerId, parentId, id)
    await db.coinPlace.upsert({
      where,
      create: { ownerId, id, name, kind, parentId },
      update: { name, kind, parentId },
    })
    return
  }
  if (input.action === 'start') {
    const { kind, placeId, coinId } = input
    if (
      (kind === 'append') !== !!coinId ||
      (kind === 'place' && !placeId) ||
      (kind === 'append' && placeId)
    )
      throw new BadRequestException('Invalid target')
    await pathFor(db, ownerId, placeId)
    if (coinId && !(await db.coin.findUnique({ where: { ownerId_id: { ownerId, id: coinId } } })))
      missing()
    const batch = await db.coinBatch.upsert({
      where,
      create: { ownerId, id, kind, placeId, coinId },
      update: {},
    })
    if (
      batch.kind !== kind ||
      batch.placeId !== placeId ||
      (kind === 'append' && batch.coinId !== coinId)
    )
      conflict()
    return
  }
  if (input.action === 'finish') return finish(db, ownerId, input)
  const coin = await db.coin.findUnique({
    where,
    include: { placements: { where: { until: null, original: true } } },
  })
  if (!coin) missing()
  if (coin.version !== input.version) conflict()
  const version = { increment: 1 }
  if (input.action === 'edit') {
    const { title, note, condition, contributor, source } = input
    await db.coin.update({ where, data: { version, title, note, condition, contributor, source } })
    return
  }
  const correcting = input.action === 'correct'
  const next = await placement(db, ownerId, id, correcting, input.placeId, input.position)
  if (correcting) {
    const p = coin.placements[0]
    await db.coinCorrection.create({
      data: {
        ownerId,
        coinId: id,
        reason: input.reason,
        before: {
          original: coin.original,
          placeId: p?.placeId ?? null,
          path: p?.path ?? [],
          position: p?.position ?? '',
        },
        after: { original: input.original, ...next },
      },
    })
  }
  await db.coin.update({
    where,
    data: { version, ...(correcting ? { original: input.original } : {}) },
  })
}

async function finish(
  db: Db,
  ownerId: string,
  input: Extract<CoinCommand, { action: 'finish' }>
): Promise<void> {
  const { id, files, original, command, position } = input
  const where = { ownerId_id: { ownerId, id } }
  const batch = await db.coinBatch.findUnique({ where })
  if (!batch) missing()
  const digest = createHash('sha256').update(JSON.stringify(input)).digest('hex')
  if (batch.command) {
    if (batch.command !== command || batch.digest !== digest) conflict()
    return
  }
  if (await db.coinBatch.findFirst({ where: { ownerId, command } })) conflict()
  for (const [ordinal, file] of files.entries()) {
    const result = await db.coinPhoto.updateMany({
      where: { ownerId, batchId: id, id: file.id, state: 'ready' },
      data: { state: 'attached', role: file.role, ordinal },
    })
    if (result.count !== 1) conflict()
  }
  await db.coinPhoto.updateMany({
    where: { ownerId, batchId: id, state: { in: ['pending', 'ready'] } },
    data: { state: 'discard' },
  })
  if (batch.kind === 'new') {
    const archive = await db.coinArchive.update({
      where: { ownerId },
      data: { nextNumber: { increment: 1 } },
    })
    await db.coin.create({
      data: {
        ownerId,
        id,
        number: archive.nextNumber - 1,
        original,
        title: '',
        condition: '',
        source: '',
        contributor: '',
        note: '',
      },
    })
    await placement(db, ownerId, id, false, batch.placeId, position)
    if (original) await placement(db, ownerId, id, true, batch.placeId, position)
  }
  await db.coinBatch.update({
    where,
    data: { command, digest, coinId: batch.kind === 'new' ? id : batch.coinId },
  })
}
