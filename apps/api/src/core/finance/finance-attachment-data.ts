import { createHash } from 'node:crypto'

import {
  FINANCE_ATTACHMENT_CONTENT_TYPES,
  type FinanceAttachmentInfo,
  financeAttachmentSchema,
} from '@amcore/shared'

import { BadRequestException, NotFoundException } from '../../common/exceptions/index.js'
import type { FinanceAttachment, Prisma } from '../../generated/prisma/client.js'

export type AttachmentPath = { operationId: string; attachmentId: string }
export type UploadedAttachment = { buffer: Buffer; originalname: string }

export async function inspectAttachment(
  file: UploadedAttachment
): Promise<Omit<FinanceAttachmentInfo, 'id'> & { contentHash: string }> {
  if (!file?.buffer) throw new BadRequestException('File is required')
  const { fileTypeFromBuffer } = await import('file-type')
  const detected = await fileTypeFromBuffer(file.buffer).catch(() => undefined)
  const contentType = FINANCE_ATTACHMENT_CONTENT_TYPES.find((type) => type === detected?.mime)
  if (!contentType) throw new BadRequestException('Unsupported finance attachment type')
  const basename = file.originalname.split(/[\\/]/).at(-1) ?? ''
  const cleanName = Array.from(basename)
    .filter((character) => {
      const code = character.charCodeAt(0)
      return code >= 32 && code !== 127
    })
    .join('')
    .trim()
  return {
    name: cleanName?.slice(0, 255) || 'attachment',
    contentType,
    sizeBytes: file.buffer.length,
    contentHash: createHash('sha256').update(file.buffer).digest('hex'),
  }
}

export function asAttachment(row: FinanceAttachment): FinanceAttachmentInfo {
  return financeAttachmentSchema.parse({
    id: row.id,
    name: row.name,
    contentType: row.contentType,
    sizeBytes: row.sizeBytes,
    previewStatus: row.previewReady
      ? 'ready'
      : row.contentType.startsWith('image/') && row.previewAfter
        ? 'pending'
        : 'unavailable',
  })
}

export async function lockFinanceOperation(
  db: Prisma.TransactionClient,
  ownerId: string,
  operationId: string
): Promise<void> {
  const rows = await db.$queryRaw<Array<{ id: string }>>`
    SELECT id FROM finance.operations WHERE "ownerId" = ${ownerId} AND id = ${operationId}::uuid FOR UPDATE
  `
  if (!rows.length) throw new NotFoundException('Finance operation')
}

export function attachmentKey(
  ownerId: string,
  { operationId, attachmentId }: AttachmentPath
): { ownerId_operationId_id: Prisma.FinanceAttachmentOwnerIdOperationIdIdCompoundUniqueInput } {
  return { ownerId_operationId_id: { ownerId, operationId, id: attachmentId } }
}
