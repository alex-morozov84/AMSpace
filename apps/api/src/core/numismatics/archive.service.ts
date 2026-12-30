import { Inject, Injectable } from '@nestjs/common'

import {
  type CoinArchiveView,
  type CoinCommand,
  type CoinFilters,
  type CoinGalleryQuery,
  type CoinPage,
  type CoinTarget,
  type CoinView,
  type RequestPrincipal,
} from '@amcore/shared'

import { ForbiddenException } from '../../common/exceptions/index.js'
import type { Prisma } from '../../generated/prisma/client.js'
import {
  IMAGE_PROCESSOR,
  type ImageProcessor,
  MEDIA_PRESETS,
} from '../../infrastructure/media/index.js'
import { StorageService } from '../../infrastructure/storage/index.js'
import { PrismaService } from '../../prisma/index.js'
import { principalBrowserBinding } from '../auth/mfa/mfa-principal-binding.js'
import { PortalAccessService } from '../organizations/portal-access.service.js'

import { apply, conflict, missing, reserve } from './archive.js'
import { filterOptions, gallery } from './gallery.js'
import { inspect, photoKey, sourceKey } from './photos.js'
import { detail, snapshot } from './snapshot.js'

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
    mode: 'open' | 'create' | 'existing' | 'upload' = 'existing',
    batchId?: string
  ): Promise<T> {
    if (actor.type !== 'jwt') deny()
    // A copy loses its private browser binding but retains the signed browserBound claim.
    const binding = principalBrowserBinding(actor)
    if (binding ? binding.audience !== 'product' : actor.browserBound) deny()
    const ownerId = actor.sub
    return this.prisma.$transaction(
      async (db) => {
        const rights = await this.access.read(ownerId, db)
        if (!rights.apps.includes('numismatics')) deny()
        if (mode === 'create') {
          if (!rights.owner) deny()
          await db.coinArchive.createMany({ data: [{ ownerId }], skipDuplicates: true })
        }
        // Wait for this upload before locking the collection. Unrelated coins stay available.
        if (batchId) {
          await db.$queryRaw`SELECT id FROM numismatics."CoinBatch"
            WHERE "ownerId"=${ownerId} AND id=${batchId}::uuid FOR NO KEY UPDATE`
        }
        if (mode === 'upload') {
          if (!batchId || !(await db.coinArchive.findUnique({ where: { ownerId } }))) deny()
          return operation(db, ownerId, true)
        }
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
        exists ? snapshot(db, ownerId) : { exists: false, places: [], drafts: [] },
      'open'
    )
  }
  filters(actor: RequestPrincipal): Promise<CoinFilters> {
    return this.run(actor, filterOptions)
  }
  gallery(actor: RequestPrincipal, input: CoinGalleryQuery): Promise<CoinPage> {
    return this.run(actor, (db, ownerId) => gallery(db, ownerId, input))
  }
  detail(actor: RequestPrincipal, id: string): Promise<CoinView> {
    return this.run(actor, (db, ownerId) => detail(db, ownerId, id))
  }
  change(actor: RequestPrincipal, input: CoinCommand): Promise<CoinArchiveView> {
    return this.run(
      actor,
      async (db, ownerId) => {
        if (input.action !== 'create') await apply(db, ownerId, input)
        return snapshot(db, ownerId)
      },
      input.action === 'create' ? 'create' : 'existing',
      input.action === 'pause' || input.action === 'finish' || input.action === 'discard'
        ? input.id
        : undefined
    )
  }
  preview(actor: RequestPrincipal, id: string): Promise<{ preview: boolean }> {
    return this.run(actor, async (db, ownerId) => {
      const row = await db.coinPhoto.findFirst({
        where: { ownerId, id, state: 'attached' },
        select: { preview: true },
      })
      if (!row) missing()
      return row
    })
  }
  async download(actor: RequestPrincipal, id: string, variant: string): Promise<string | Buffer> {
    const result = await this.run(actor, async (db, ownerId) => {
      const row = await db.coinPhoto.findUnique({ where: { ownerId_id: { ownerId, id } } })
      if (!row || !['ready', 'attached'].includes(row.state)) missing()
      if (row.state === 'ready' && variant !== 'original') return { source: sourceKey(ownerId, id) }
      if (variant !== 'original' && !row.preview) missing()
      return photoKey(ownerId, id, variant)
    })
    if (typeof result === 'string') return result
    // Reopened drafts have no browser File. Render a transient thumbnail so cancellation
    // cannot leave stored derivatives or race a worker publishing them.
    const input = await this.storage.download(result.source)
    const spec = MEDIA_PRESETS['private-attachment'].derivatives.find((d) => d.name === variant)!
    return (await this.processor.process(input, spec)).buffer
  }
  async upload(
    actor: RequestPrincipal,
    batchId: string,
    id: string,
    target: CoinTarget,
    bytes: Buffer
  ): Promise<{ id: string }> {
    await this.run(actor, async () => undefined)
    const data = await inspect(this.processor, bytes)
    await this.run(
      actor,
      async (db, ownerId) => {
        const old = await db.coinPhoto.findUnique({ where: { ownerId_id: { ownerId, id } } })
        if (old) {
          if (old.hash !== data.hash || old.batchId !== batchId) conflict()
          return
        }
        await reserve(db, ownerId, batchId, target)
        await db.coinPhoto.create({ data: { ownerId, id, batchId, ...data, state: 'pending' } })
      },
      'existing',
      batchId
    )
    return this.run(
      actor,
      async (db, ownerId) => {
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
      },
      'upload',
      batchId
    )
  }
}
