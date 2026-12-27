import { Inject, Injectable } from '@nestjs/common'

import { type CoinArchiveView, type CoinCommand, type RequestPrincipal } from '@amcore/shared'

import { ForbiddenException } from '../../common/exceptions/index.js'
import type { Prisma } from '../../generated/prisma/client.js'
import { IMAGE_PROCESSOR, type ImageProcessor } from '../../infrastructure/media/index.js'
import { StorageService } from '../../infrastructure/storage/index.js'
import { PrismaService } from '../../prisma/index.js'
import { PortalAccessService } from '../organizations/portal-access.service.js'

import { apply, conflict, missing } from './archive.js'
import { inspect, photoKey, sourceKey } from './photos.js'
import { snapshot } from './snapshot.js'

function deny(): never {
  throw new ForbiddenException('Private collection')
}
@Injectable()
export class ArchiveService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: PortalAccessService,
    private readonly storage: StorageService,
    @Inject(IMAGE_PROCESSOR) private readonly processor: ImageProcessor
  ) {}
  private run<T>(
    actor: RequestPrincipal,
    operation: (db: Prisma.TransactionClient, ownerId: string, exists: boolean) => Promise<T>,
    mode: 'open' | 'create' | 'existing' = 'existing'
  ): Promise<T> {
    if (actor.type !== 'jwt' || actor.staffSession) deny()
    const ownerId = actor.sub
    return this.prisma.$transaction(
      async (db) => {
        const rights = await this.access.read(ownerId, db)
        if (!rights.apps.includes('numismatics')) deny()
        if (mode === 'create') {
          if (!rights.owner) deny()
          await db.coinArchive.createMany({ data: [{ ownerId }], skipDuplicates: true })
        }
        // Serialize changes to the single archive, including moves and closure of a batch.
        const [archive] = await db.$queryRaw<
          { ownerId: string }[]
        >`SELECT "ownerId" FROM numismatics."CoinArchive" WHERE singleton=1 FOR UPDATE`
        if (archive?.ownerId !== ownerId && (archive || mode !== 'open' || !rights.owner)) deny()
        return operation(db, ownerId, !!archive)
      },
      { timeout: 30000 }
    )
  }
  read(actor: RequestPrincipal): Promise<CoinArchiveView> {
    return this.run(
      actor,
      async (db, ownerId, exists) =>
        exists ? snapshot(db, ownerId) : { exists: false, places: [], coins: [], drafts: [] },
      'open'
    )
  }
  change(actor: RequestPrincipal, input: CoinCommand): Promise<CoinArchiveView> {
    return this.run(
      actor,
      async (db, ownerId) => {
        if (input.action !== 'create') await apply(db, ownerId, input)
        return snapshot(db, ownerId)
      },
      input.action === 'create' ? 'create' : 'existing'
    )
  }
  download(actor: RequestPrincipal, id: string, variant: string): Promise<string> {
    return this.run(actor, async (db, ownerId) => {
      const row = await db.coinPhoto.findUnique({ where: { ownerId_id: { ownerId, id } } })
      if (
        !row ||
        !['ready', 'attached'].includes(row.state) ||
        (variant !== 'original' && !row.preview)
      )
        missing()
      return photoKey(ownerId, id, variant)
    })
  }
  async upload(
    actor: RequestPrincipal,
    batchId: string,
    id: string,
    bytes: Buffer
  ): Promise<{ id: string }> {
    await this.run(actor, async (db, ownerId) => {
      if (!(await db.coinBatch.findUnique({ where: { ownerId_id: { ownerId, id: batchId } } })))
        missing()
    })
    const data = await inspect(this.processor, bytes)
    await this.run(actor, async (db, ownerId) => {
      const old = await db.coinPhoto.findUnique({ where: { ownerId_id: { ownerId, id } } })
      if (old) {
        if (old.hash !== data.hash || old.batchId !== batchId) conflict()
        return
      }
      const batch = await db.coinBatch.findUnique({
        where: { ownerId_id: { ownerId, id: batchId } },
      })
      if (!batch || batch.command) conflict()
      await db.coinPhoto.create({ data: { ownerId, id, batchId, ...data, state: 'pending' } })
    })
    return this.run(actor, async (db, ownerId) => {
      const where = { ownerId_id: { ownerId, id } }
      const row = await db.coinPhoto.findUnique({ where })
      if (!row || row.state === 'discard' || row.state === 'removed') conflict()
      if (row.state === 'pending') {
        await this.storage.upload({
          key: sourceKey(ownerId, id),
          body: bytes,
          contentType: 'image/' + data.format,
          visibility: 'private',
        })
        await db.coinPhoto.update({ where, data: { state: 'ready' } })
      }
      return { id }
    })
  }
}
