import { createHash } from 'node:crypto'

import { type CoinCommand, type CoinTarget } from '@amcore/shared'

import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '../../common/exceptions/index.js'
import { Prisma } from '../../generated/prisma/client.js'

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
  position: string,
  recordedPath?: string[]
): Promise<{ placeId: string | null; position: string; path: string[] }> {
  const key = { ownerId, coinId, original }
  await db.coinPlacement.updateMany({ where: { ...key, until: null }, data: { until: new Date() } })
  const path = recordedPath ?? (await pathFor(db, ownerId, placeId))
  if (placeId) await db.coinPlacement.create({ data: { ...key, placeId, position, path } })
  return { placeId, position: placeId ? position : '', path }
}

// The batch lock covers both this comparison and the terminal write.
// Never discard an unseen upload, even if another tab only completed a retry.
async function checkFrames(
  db: Db,
  ownerId: string,
  batchId: string,
  expected: { id: string; state: string }[]
): Promise<void> {
  const actual = await db.coinPhoto.findMany({
    where: { ownerId, batchId, state: { in: ['pending', 'ready'] } },
    select: { id: true, state: true },
  })
  const known = new Map(expected.map((p) => [p.id, p.state]))
  if (
    !actual.length ||
    actual.length !== known.size ||
    actual.some((p) => known.get(p.id) !== p.state)
  )
    conflict()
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
  if (input.action === 'pause') {
    const batch = await db.coinBatch.findUnique({
      where,
      include: { photos: { where: { state: { in: ['ready', 'pending'] } }, select: { id: true } } },
    })
    if (!batch || batch.command || !batch.photos.length) conflict()
    const prior = (batch.selection as { revision: string } | null)?.revision ?? null
    if (prior === input.selection.revision) return
    if (
      prior !== input.previous ||
      input.selection.choices.some((f) => !batch.photos.some((p) => p.id === f.id))
    )
      conflict()
    await pathFor(db, ownerId, input.selection.placeId)
    await db.coinBatch.update({ where, data: { selection: input.selection } })
    return
  }
  if (input.action === 'discard') {
    const batch = await db.coinBatch.findUnique({ where })
    if (!batch) missing()
    if (
      batch.command ||
      ((batch.selection as { revision: string } | null)?.revision ?? null) !== input.previous
    )
      conflict()
    await checkFrames(db, ownerId, id, input.expected)
    await db.coinBatch.update({ where, data: { selection: Prisma.DbNull } })
    await db.coinPhoto.updateMany({
      where: { ownerId, batchId: id, state: { in: ['pending', 'ready'] } },
      data: { state: 'discard' },
    })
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
    const {
      title,
      note,
      condition,
      contributor,
      source,
      denomination,
      year,
      country,
      metal,
      weight,
      diameter,
      edgeType,
      mint,
      mintMark,
      series,
      description,
    } = input
    await db.coin.update({
      where,
      data: {
        version,
        title,
        note,
        condition,
        contributor,
        source,
        denomination,
        year,
        country,
        metal,
        weight,
        diameter,
        edgeType,
        mint,
        mintMark,
        series,
        description,
      },
    })
    return
  }
  const correcting = input.action === 'correct'
  const originalPlace = coin.placements[0]
  const path =
    correcting && originalPlace?.placeId === input.placeId ? originalPlace?.path : undefined
  const next = await placement(db, ownerId, id, correcting, input.placeId, input.position, path)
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
  if (
    ((batch.selection as { revision: string } | null)?.revision ?? null) !==
    (input.previous ?? null)
  )
    conflict()
  await checkFrames(
    db,
    ownerId,
    id,
    input.expected ?? files.map((f) => ({ id: f.id, state: 'ready' }))
  )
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
    const placeId = input.placeId === undefined ? batch.placeId : input.placeId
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
        ...input.details,
      },
    })
    await placement(db, ownerId, id, false, placeId, position)
    if (original) await placement(db, ownerId, id, true, placeId, position)
  }
  await db.coinBatch.update({
    where,
    data: {
      command,
      digest,
      selection: Prisma.DbNull,
      coinId: batch.kind === 'new' ? id : batch.coinId,
    },
  })
}

// The first valid photo and the batch are reserved in one transaction. Terminal rows
// survive physical cleanup so a delayed upload cannot reopen a discarded batch.
export async function reserve(
  db: Db,
  ownerId: string,
  id: string,
  target: CoinTarget
): Promise<void> {
  const { kind, placeId = null, coinId = null } = target
  if (
    (kind === 'append') !== !!coinId ||
    (kind === 'place' && !placeId) ||
    (kind === 'append' && placeId)
  )
    throw new BadRequestException('Invalid target')
  const where = { ownerId_id: { ownerId, id } }
  const old = await db.coinBatch.findUnique({ where })
  if (old) {
    if (old.command || old.kind !== kind || old.placeId !== placeId || old.coinId !== coinId)
      conflict()
    const discarded = await db.coinPhoto.findFirst({
      where: { ownerId, batchId: id, state: { in: ['discard', 'removed'] } },
    })
    if (discarded) conflict()
    return
  }
  await pathFor(db, ownerId, placeId)
  if (coinId && !(await db.coin.findUnique({ where: { ownerId_id: { ownerId, id: coinId } } })))
    missing()
  await db.coinBatch.create({ data: { ownerId, id, kind, placeId, coinId } })
}
