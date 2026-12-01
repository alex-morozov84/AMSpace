import { z } from 'zod'

const catalogValue = z.string().trim().min(1).max(120)

export const financeCatalogChoiceSchema = z
  .strictObject({
    group: z.enum(['expense', 'income', 'merchant']),
    value: catalogValue,
    category: catalogValue.optional(),
    favorite: z.boolean(),
  })
  .refine(({ group, category }) => !category || group === 'merchant')

export const financeCatalogSchema = z.strictObject({ items: z.array(financeCatalogChoiceSchema) })

export const financeCatalogNameKey = (value: string): string => value.normalize('NFC').toLowerCase()

export type FinanceCatalogChoice = z.infer<typeof financeCatalogChoiceSchema>
export type FinanceCatalog = z.infer<typeof financeCatalogSchema>

export const financeCatalogRenameSchema = z.strictObject({
  group: financeCatalogChoiceSchema.shape.group,
  from: catalogValue,
  to: catalogValue,
})
export const financeCatalogRenameImpactSchema = z.strictObject({
  operations: z.number().int().nonnegative(),
  destination: catalogValue,
  merge: z.boolean(),
})
export const financeCatalogRenameCommandSchema = financeCatalogRenameSchema.extend({
  expected: financeCatalogRenameImpactSchema,
})
export type FinanceCatalogRename = z.infer<typeof financeCatalogRenameSchema>
export type FinanceCatalogRenameCommand = z.infer<typeof financeCatalogRenameCommandSchema>
export type FinanceCatalogRenameImpact = z.infer<typeof financeCatalogRenameImpactSchema>
