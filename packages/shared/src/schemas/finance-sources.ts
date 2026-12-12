import { z } from 'zod'

export const FINANCE_SOURCE_CONFLICT = 'FINANCE_SOURCE_CONFLICT'
export const FINANCE_SOURCE_LINKED = 'FINANCE_SOURCE_LINKED'
const name = z.string().trim().min(1).max(120)
export const financeSourceRefSchema = z.strictObject({ id: z.uuid(), name })
export const financeSourceChoiceSchema = z.union([
  financeSourceRefSchema.pick({ id: true }),
  financeSourceRefSchema.pick({ name: true }),
])
export const financeSourceSchema = financeSourceRefSchema.extend({
  archived: z.boolean(),
  favorite: z.boolean(),
})
export const financeSourceSearchSchema = z.strictObject({
  query: z.string().trim().max(120).optional(),
  after: z.uuid().optional(),
  archived: z.literal('true').optional(),
})
export const financeSourcesSchema = z.strictObject({
  items: z.array(financeSourceSchema),
  next: z.uuid().optional(),
  exact: z.boolean(),
})
const contacts = {
  contact: name.nullable(),
  phone: z.string().trim().min(1).max(60).nullable(),
  telegram: name.nullable(),
  email: z.email().max(254).nullable(),
  note: z.string().trim().min(1).max(2000).nullable(),
}
export const financeSourceDetailSchema = financeSourceSchema.extend({
  ...contacts,
  merchant: financeSourceRefSchema.nullable(),
  operations: z.number().int().nonnegative(),
})
export const financeSourceCreateSchema = z.strictObject({
  name,
  ...contacts,
  phone: z
    .string()
    .trim()
    .max(60)
    .regex(/^\+?[\d(][\d ()-]*\d$/)
    .refine((value) => {
      const digits = value.replace(/\D/g, '')
      return (
        digits.length >= 7 &&
        digits.length <= 15 &&
        (!value.startsWith('+7') || digits.length === 11) &&
        /^[^()]*?(?:\(\d+\)[^()]*)?$/.test(value)
      )
    })
    .nullable(),
  telegram: name.regex(/^@?[a-zA-Z0-9_]{1,32}$/).nullable(),
  merchantId: z.uuid().nullable(),
  favorite: z.boolean(),
})
export const financeSourceEditSchema = z.union([
  financeSourceCreateSchema
    .partial({
      phone: true,
      contact: true,
      email: true,
      telegram: true,
      note: true,
      favorite: true,
    })
    .extend({
      expectedName: name,
      expectedOperations: z.number().int().nonnegative(),
      expectedMerchantId: z.uuid().nullable(),
    }),
  z.strictObject({ favorite: z.boolean() }),
  z.strictObject({ archived: z.boolean() }),
])
export type FinanceSourceRef = z.infer<typeof financeSourceRefSchema>
export type FinanceSource = z.infer<typeof financeSourceSchema>
export type FinanceSourceDetail = z.infer<typeof financeSourceDetailSchema>
export type FinanceSourceCreate = z.infer<typeof financeSourceCreateSchema>
export type FinanceSourceEdit = z.infer<typeof financeSourceEditSchema>
