import { z } from 'zod'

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

export const financeOperationInputSchema = z.strictObject({
  kind: z.enum(['expense', 'income']),
  occurredAt: z.iso.datetime({ offset: true, precision: 3 }),
  amountMinor: z.number().int().positive(),
  currency: z.literal('RUB'),
  category: z.string().trim().min(1).max(120).nullable(),
  needsReview: z.boolean(),
  merchant: z.string().trim().min(1).max(120).nullable(),
  description: z.string().trim().max(500).nullable(),
  note: z.string().trim().max(2000).nullable(),
  tripId: z.uuid().nullable().optional(),
  receiptLinks: z.array(financeReceiptLinkSchema).max(10).optional(),
})
export const financeOperationIdSchema = z.strictObject({ id: z.uuid() })
export const financeCreateOperationSchema = financeOperationInputSchema.extend({
  id: financeOperationIdSchema.shape.id,
})
export const financeOperationSchema = financeCreateOperationSchema

const financeCursorSchema = z.object({
  occurredAt: financeOperationInputSchema.shape.occurredAt,
  id: financeOperationIdSchema.shape.id,
})
export const financeOperationListSchema = z.strictObject({
  items: z.array(financeOperationSchema),
  next: financeCursorSchema.nullable(),
})
export const financeOperationListQuerySchema = z
  .strictObject({
    before: financeCursorSchema.shape.occurredAt.optional(),
    beforeId: financeCursorSchema.shape.id.optional(),
    tripId: z.uuid().optional(),
    after: financeCursorSchema.shape.occurredAt.optional(),
    through: financeCursorSchema.shape.occurredAt.optional(),
  })
  .refine(({ before, beforeId }) => Boolean(before) === Boolean(beforeId))
  .refine(({ after, through }) => !after || !through || Date.parse(after) < Date.parse(through))

export type FinanceOperationInput = z.infer<typeof financeOperationInputSchema>
export type FinanceOperation = z.infer<typeof financeOperationSchema>
export type FinanceOperationList = z.infer<typeof financeOperationListSchema>
