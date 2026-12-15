import { z } from 'zod'

import { financeAttachmentListSchema } from './finance-attachments'
import { financeSourceChoiceSchema, financeSourceRefSchema } from './finance-sources'

export const financeReceiptLinkSchema = z
  .string()
  .trim()
  .max(4096)
  .pipe(
    z.url({ protocol: /^https?$/ }).refine((value) => {
      const url = new URL(value)
      return /^https?:\/\//i.test(value) && !url.username && !url.password
    })
  )

const financeTagName = z.string().trim().min(1).max(80)
export const financeTagSchema = z.strictObject({ id: z.uuid(), name: financeTagName })
export const financeTagsSchema = z.strictObject({
  items: z.array(financeTagSchema),
  next: z.uuid().optional(),
  exact: z.boolean().optional(),
})
export const financeTagSearchSchema = z.strictObject({
  query: z.string().trim().max(80).optional(),
  after: z.uuid().optional(),
  id: z.union([z.uuid(), z.array(z.uuid()).min(1).max(20)]).optional(),
})
export const financeTagSelectionSchema = z.union([
  z.strictObject({ id: z.uuid() }),
  z.strictObject({ name: financeTagName }),
])
export type FinanceTag = z.infer<typeof financeTagSchema>
export type FinanceTagSelection = z.infer<typeof financeTagSelectionSchema>

export const financeOperationInputSchema = z.strictObject({
  kind: z.enum(['expense', 'income']),
  occurredAt: z.iso.datetime({ offset: true, precision: 3 }),
  amountMinor: z.number().int().positive(),
  currency: z.literal('RUB'),
  category: z.string().trim().min(1).max(120).nullable(),
  needsReview: z.boolean(),
  source: financeSourceChoiceSchema.nullable().optional(),
  merchant: z.string().trim().min(1).max(120).nullable(),
  description: z.string().trim().max(500).nullable(),
  note: z.string().trim().max(2000).nullable(),
  tripId: z.uuid().nullable().optional(),
  accountId: z.uuid().nullable().optional(),
  receiptLinks: z.array(financeReceiptLinkSchema).max(10).optional(),
  tags: z.array(financeTagSelectionSchema).max(20).optional(),
  catalogCategory: z.boolean().optional(),
  attachMerchant: z.boolean().optional(),
  catalogMerchant: z.boolean().optional(),
})
export const financeOperationIdSchema = z.strictObject({ id: z.uuid() })
export const financeCreateOperationSchema = financeOperationInputSchema.extend({
  id: financeOperationIdSchema.shape.id,
})
export const financeOperationSchema = financeCreateOperationSchema.extend({
  tags: z.array(financeTagSchema).optional(),
  source: financeSourceRefSchema.optional(),
  attachments: financeAttachmentListSchema.shape.items.optional(),
})

const financeCursorSchema = z.object({
  occurredAt: financeOperationInputSchema.shape.occurredAt,
  id: financeOperationIdSchema.shape.id,
})
export const financeOperationListSchema = z.strictObject({
  items: z.array(financeOperationSchema),
  next: financeCursorSchema.nullable(),
})
const financeFilterCategory = z.string().min(1).max(120)

export const financeOperationFiltersSchema = z.strictObject({
  tripId: z.uuid().optional(),
  query: z.string().trim().min(1).max(120).optional(),
  tripScope: z.enum(['with', 'without']).optional(),
  accountId: z.uuid().optional(),
  kind: financeOperationInputSchema.shape.kind.optional(),
  category: z
    .union([financeFilterCategory, z.array(financeFilterCategory).min(1).max(100)])
    .optional(),
  tag: z.union([z.uuid(), z.array(z.uuid()).min(1).max(20)]).optional(),
  review: z.literal('true').optional(),
  reconciliation: z.literal('true').optional(),
  after: financeCursorSchema.shape.occurredAt.optional(),
  through: financeCursorSchema.shape.occurredAt.optional(),
})

export const financeOperationRepresentationSchema = z.strictObject({
  includeSource: z.literal('true').optional(),
  includeTags: z.literal('true').optional(),
})

export const financeOperationListQuerySchema = z
  .strictObject({
    ...financeOperationFiltersSchema.shape,
    ...financeOperationRepresentationSchema.shape,
    before: financeCursorSchema.shape.occurredAt.optional(),
    beforeId: financeCursorSchema.shape.id.optional(),
  })
  .refine(({ before, beforeId }) => Boolean(before) === Boolean(beforeId))
  .refine(({ after, through }) => !after || !through || Date.parse(after) < Date.parse(through))

export type FinanceOperationInput = z.infer<typeof financeOperationInputSchema>
export type FinanceOperation = z.infer<typeof financeOperationSchema>
export type FinanceOperationList = z.infer<typeof financeOperationListSchema>

export type FinanceOperationFilters = z.infer<typeof financeOperationFiltersSchema>
export type FinanceOperationListQuery = z.infer<typeof financeOperationListQuerySchema>
