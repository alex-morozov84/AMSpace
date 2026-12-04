import { HttpStatus, Injectable } from '@nestjs/common'

import {
  FINANCE_ATTACHMENT_COUNT_LIMIT,
  FINANCE_ATTACHMENT_LIMIT_REACHED,
  type FinanceAttachmentInfo,
  type FinanceAttachmentList,
  type FinanceAttachmentVariant,
} from '@amcore/shared'

import {
  AppException,
  ConflictException,
  NotFoundException,
} from '../../common/exceptions/index.js'
import type { Prisma } from '../../generated/prisma/client.js'
import { MEDIA_PRESETS } from '../../infrastructure/media/index.js'
import { StorageService } from '../../infrastructure/storage/index.js'

import {
  asAttachment,
  attachmentKey,
  type AttachmentPath,
  inspectAttachment,
  lockFinanceOperation,
  type UploadedAttachment,
} from './finance-attachment-data.js'
import { FINANCE_PREVIEW_PRESET, queueFinanceFileRemoval } from './finance-attachment-preview.js'
import { FinanceSessionService } from './finance-session.service.js'

@Injectable()
export class FinanceAttachmentsService {
  constructor(
    private readonly session: FinanceSessionService,
    private readonly storage: StorageService
  ) {}

  async upload(
    ownerId: string,
    path: AttachmentPath,
    file: UploadedAttachment
  ): Promise<FinanceAttachmentInfo> {
    const data = await inspectAttachment(file)
    const where = attachmentKey(ownerId, path)
    await this.session.forOwner(ownerId, async (db) => {
      await lockFinanceOperation(db, ownerId, path.operationId)
      const existing = await db.financeAttachment.findUnique({ where })
      if (existing) {
        if (existing.contentHash !== data.contentHash || existing.name !== data.name) {
          throw new ConflictException('Attachment identifier already used')
        }
        return
      }
      await assertAttachmentSlot(db, ownerId, path.operationId)
      await db.financeAttachment.create({
        data: {
          ...data,
          ...where.ownerId_operationId_id,
          storageKey: `finance-attachments/${ownerId}/${path.operationId}/${path.attachmentId}`,
        },
      })
    })
    return this.session.forOwner(ownerId, async (db) => {
      await lockFinanceOperation(db, ownerId, path.operationId)
      const row = await db.financeAttachment.findUnique({ where })
      if (!row || row.state === 'deleting') throw new NotFoundException('Finance attachment')
      if (row.state === 'ready') return asAttachment(row)
      await assertAttachmentSlot(db, ownerId, path.operationId)
      await this.storage.upload({
        key: row.storageKey,
        body: file.buffer,
        contentType: data.contentType,
      })
      return asAttachment(
        await db.financeAttachment.update({
          where,
          data: { state: 'ready', previewAfter: new Date() },
        })
      )
    })
  }

  list(ownerId: string, operationId: string): Promise<FinanceAttachmentList> {
    return this.session.forOwner(ownerId, async (db) => {
      const operation = await db.financeOperation.findUnique({
        where: { ownerId_id: { ownerId, id: operationId } },
        select: { id: true },
      })
      if (!operation) throw new NotFoundException('Finance operation')
      const items = await db.financeAttachment.findMany({
        where: { ownerId, operationId, state: 'ready' },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      })
      return { items: items.map(asAttachment) }
    })
  }

  findDownloadKey(
    ownerId: string,
    path: AttachmentPath,
    variant?: FinanceAttachmentVariant
  ): Promise<string> {
    return this.session.forOwner(ownerId, async (db) => {
      const row = await db.financeAttachment.findUnique({ where: attachmentKey(ownerId, path) })
      if (!row || row.state !== 'ready') throw new NotFoundException('Finance attachment')
      if (!variant) return row.storageKey
      const index = MEDIA_PRESETS[FINANCE_PREVIEW_PRESET].derivatives.findIndex(
        (spec) => spec.name === variant
      )
      const key = row.previewReady ? row.previewKeys[index] : undefined
      if (!key) throw new NotFoundException('Finance attachment preview')
      return key
    })
  }

  async regeneratePreview(ownerId: string, path: AttachmentPath, key: string): Promise<void> {
    await this.session.forOwner(ownerId, (db) =>
      db.financeAttachment.updateMany({
        where: {
          ...attachmentKey(ownerId, path).ownerId_operationId_id,
          state: 'ready',
          previewReady: true,
          previewKeys: { has: key },
        },
        data: { previewReady: false, previewAfter: new Date(), previewAttempts: 0 },
      })
    )
  }

  async remove(ownerId: string, path: AttachmentPath): Promise<void> {
    const where = attachmentKey(ownerId, path)
    const row = await this.session.forOwner(ownerId, async (db) => {
      await lockFinanceOperation(db, ownerId, path.operationId)
      const existing = await db.financeAttachment.findUnique({ where })
      if (!existing) throw new NotFoundException('Finance attachment')
      const deleting = await db.financeAttachment.update({ where, data: { state: 'deleting' } })
      await queueFinanceFileRemoval(db, [deleting.storageKey])
      const cleanupAfter = deleting.previewAfter ?? new Date()
      await queueFinanceFileRemoval(db, deleting.previewKeys, cleanupAfter)
      return deleting
    })
    await this.storage.delete(row.storageKey)
  }
}

// The operation lock holds through promotion. Interrupted uploads keep their
// retry identity, while only completed attachments occupy a visible slot.
async function assertAttachmentSlot(
  db: Prisma.TransactionClient,
  ownerId: string,
  operationId: string
): Promise<void> {
  const count = await db.financeAttachment.count({
    where: { ownerId, operationId, state: 'ready' },
  })
  if (count >= FINANCE_ATTACHMENT_COUNT_LIMIT)
    throw new AppException(
      'Finance attachment limit reached',
      HttpStatus.CONFLICT,
      FINANCE_ATTACHMENT_LIMIT_REACHED
    )
}
