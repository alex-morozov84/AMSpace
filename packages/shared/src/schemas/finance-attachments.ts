import { z } from 'zod'

export const FINANCE_ATTACHMENT_COUNT_LIMIT = 5
export const FINANCE_ATTACHMENT_LIMIT_REACHED = 'FINANCE_ATTACHMENT_LIMIT_REACHED'
export const FINANCE_ATTACHMENT_MAX_MIB = 10
export const FINANCE_ATTACHMENT_MAX_BYTES = FINANCE_ATTACHMENT_MAX_MIB * 1024 * 1024
export const FINANCE_ATTACHMENT_CONTENT_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
] as const

export const financeAttachmentPathSchema = z.strictObject({
  operationId: z.uuid(),
  attachmentId: z.uuid(),
})

export const financeAttachmentVariantSchema = z.enum(['small', 'medium'])
export type FinanceAttachmentVariant = z.infer<typeof financeAttachmentVariantSchema>
export const financeAttachmentDownloadQuerySchema = z.strictObject({
  variant: financeAttachmentVariantSchema.optional(),
})

export const financeAttachmentSchema = z.strictObject({
  id: z.uuid(),
  name: z.string().min(1).max(255),
  contentType: z.enum(FINANCE_ATTACHMENT_CONTENT_TYPES),
  previewStatus: z.enum(['pending', 'ready', 'unavailable']).optional(),
  sizeBytes: z.number().int().positive().max(FINANCE_ATTACHMENT_MAX_BYTES),
})

export const financeAttachmentListSchema = z.strictObject({
  items: z.array(financeAttachmentSchema).max(FINANCE_ATTACHMENT_COUNT_LIMIT),
})

export type FinanceAttachmentInfo = z.infer<typeof financeAttachmentSchema>
export type FinanceAttachmentList = z.infer<typeof financeAttachmentListSchema>
