import { FINANCE_ATTACHMENT_MAX_BYTES } from '@amcore/shared'

import type { FinanceAttachment, Prisma } from '../../generated/prisma/client.js'
import {
  buildDerivativeKey,
  MEDIA_PRESETS,
  type ProcessImageInput,
} from '../../infrastructure/media/index.js'

export const FINANCE_PREVIEW_PRESET = 'private-attachment'

export function financePreviewInput(row: FinanceAttachment): ProcessImageInput {
  return {
    sourceKey: row.storageKey,
    ownerId: row.ownerId,
    preset: FINANCE_PREVIEW_PRESET,
    maxSourceBytes: FINANCE_ATTACHMENT_MAX_BYTES,
    version: `finance-${row.operationId}-${row.id}-1`,
    visibility: 'private' as const,
  }
}

export function financePreviewKeys(row: FinanceAttachment): string[] {
  const input = financePreviewInput(row)
  const preset = MEDIA_PRESETS[input.preset]
  return preset.derivatives.map((spec) =>
    buildDerivativeKey({
      ...input,
      keyspace: preset.keyspace,
      variant: spec.name,
      format: spec.format,
    })
  )
}

export async function queueFinanceFileRemoval(
  db: Prisma.TransactionClient,
  keys: string[],
  removedAt = new Date()
): Promise<void> {
  for (const storageKey of keys) {
    await db.financeAttachmentRemoval.upsert({
      where: { storageKey },
      create: { storageKey, removedAt },
      update: { removedAt },
    })
  }
}
