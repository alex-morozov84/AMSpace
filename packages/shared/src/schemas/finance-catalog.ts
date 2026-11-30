import { z } from 'zod'

export const financeCatalogChoiceSchema = z.strictObject({
  group: z.enum(['expense', 'income', 'merchant']),
  value: z.string().trim().min(1).max(120),
  favorite: z.boolean(),
})

export const financeCatalogSchema = z.strictObject({ items: z.array(financeCatalogChoiceSchema) })

export type FinanceCatalogChoice = z.infer<typeof financeCatalogChoiceSchema>
export type FinanceCatalog = z.infer<typeof financeCatalogSchema>
