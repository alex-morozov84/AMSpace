import { Injectable } from '@nestjs/common'

import {
  FINANCE_ATTACHMENT_COUNT_LIMIT,
  type FinanceAttachmentInfo,
  type FinanceAttachmentList,
} from '@amcore/shared'

import { ConflictException, NotFoundException } from '../../common/exceptions/index.js'
import type { FinanceAttachment, Prisma } from '../../generated/prisma/client.js'
import { StorageService } from '../../infrastructure/storage/index.js'

import {
  asAttachment,
  attachmentKey,
  type AttachmentPath,
  inspectAttachment,
  lockFinanceOperation,
  type UploadedAttachment,
} from './finance-attachment-data.js'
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
      return asAttachment(await db.financeAttachment.update({ where, data: { state: 'ready' } }))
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

  findDownload(ownerId: string, path: AttachmentPath): Promise<FinanceAttachment> {
    return this.session.forOwner(ownerId, async (db) => {
      const row = await db.financeAttachment.findUnique({ where: attachmentKey(ownerId, path) })
      if (!row || row.state !== 'ready') throw new NotFoundException('Finance attachment')
      return row
    })
  }

  async remove(ownerId: string, path: AttachmentPath): Promise<void> {
    const where = attachmentKey(ownerId, path)
    const row = await this.session.forOwner(ownerId, async (db) => {
      await lockFinanceOperation(db, ownerId, path.operationId)
      const existing = await db.financeAttachment.findUnique({ where })
      if (!existing) throw new NotFoundException('Finance attachment')
      await db.financeAttachmentRemoval.upsert({
        where: { storageKey: existing.storageKey },
        create: { storageKey: existing.storageKey },
        update: {},
      })
      return db.financeAttachment.update({ where, data: { state: 'deleting' } })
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
    throw new ConflictException('Finance attachment limit reached')
}
