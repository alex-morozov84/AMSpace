import { z } from 'zod'

export const FINANCE_CATALOG_DUPLICATE_NAME = 'FINANCE_CATALOG_DUPLICATE_NAME'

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

export const financeCatalogSearchKey = (value: string): string =>
  financeCatalogNameKey(value).replaceAll('ё', 'е')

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
  destinationGroup: catalogValue.nullable().optional(),
})
export const financeCatalogRenameCommandSchema = financeCatalogRenameSchema.extend({
  expected: financeCatalogRenameImpactSchema,
})
export type FinanceCatalogRename = z.infer<typeof financeCatalogRenameSchema>
export type FinanceCatalogRenameCommand = z.infer<typeof financeCatalogRenameCommandSchema>
export type FinanceCatalogRenameImpact = z.infer<typeof financeCatalogRenameImpactSchema>

export const financeCatalogEntryKindSchema = financeCatalogChoiceSchema.shape.group
export const financeCatalogEntrySchema = z.strictObject({
  id: z.uuid(),
  name: catalogValue,
  groupId: z.uuid().nullable(),
  archived: z.boolean(),
  linked: z.boolean(),
  favorite: z.boolean(),
})
export const financeCategoryGroupSchema = z.strictObject({ id: z.uuid(), name: catalogValue })
export const financeCategoryGroupsSchema = z.strictObject({
  items: z.array(financeCategoryGroupSchema),
})
export const financeCatalogSearchSchema = z
  .strictObject({
    kind: financeCatalogChoiceSchema.shape.group,
    relatedCategory: catalogValue.optional(),
    quick: z.literal('true').optional(),
    query: z.string().trim().max(120).optional(),
    after: z.uuid().optional(),
    groupId: z.union([z.uuid(), z.literal('ungrouped')]).optional(),
    relatedTo: z.uuid().optional(),
    links: z.enum(['linked', 'available']).optional(),
    archived: z.enum(['true', 'all']).optional(),
  })
  .refine(
    ({ links, relatedTo, relatedCategory, kind, quick, after }) =>
      (!links || Boolean(relatedTo || relatedCategory)) &&
      (!relatedCategory || (kind === 'merchant' && !relatedTo)) &&
      (kind !== 'income' || !relatedTo) &&
      (!quick || !after)
  )
export const financeCatalogSearchPageSchema = z.strictObject({
  items: z.array(financeCatalogEntrySchema),
  next: z.uuid().nullable(),
})
export const financeCatalogIdSchema = z.strictObject({ id: z.uuid() })
export const financeCategoryGroupQuerySchema = z.strictObject({
  kind: z.enum(['expense', 'income']).optional(),
})
export const financeCategoryGroupInputSchema = financeCategoryGroupSchema.extend(
  financeCategoryGroupQuerySchema.shape
)
export const financeCategoryGroupDeleteSchema = financeCatalogIdSchema.extend(
  financeCategoryGroupQuerySchema.shape
)
export type FinanceCategoryGroupInput = z.infer<typeof financeCategoryGroupInputSchema>
const catalogLinkChangeSchema = z
  .strictObject({
    id: z.uuid(),
    linked: z.boolean(),
    favorite: z.boolean(),
  })
  .refine(({ linked, favorite }) => linked || !favorite)

export const financeCatalogEntryInputSchema = z
  .strictObject({
    kind: financeCatalogEntryKindSchema,
    favorite: z.boolean().optional(),
    changes: z.array(catalogLinkChangeSchema).optional(),
    name: catalogValue,
    groupId: z.uuid().nullable().optional(),
  })
  .refine(
    ({ kind, groupId, changes }) =>
      (kind !== 'merchant' || !groupId) && (kind !== 'income' || !changes?.length)
  )
export const financeCatalogEntryEditSchema = z.strictObject({
  id: z.uuid(),
  groupId: z.uuid().nullable().optional(),
  favorite: z.boolean().optional(),
  archived: z.boolean().optional(),
  changes: z.array(catalogLinkChangeSchema).optional(),
  rename: financeCatalogRenameCommandSchema.optional(),
})
export const financeCatalogLinkInputSchema = z
  .strictObject({
    categoryId: z.uuid(),
    placeId: z.uuid(),
    linked: z.boolean(),
    favorite: z.boolean(),
  })
  .refine(({ linked, favorite }) => linked || !favorite)

export type FinanceCatalogSearch = z.infer<typeof financeCatalogSearchSchema>
export type FinanceCatalogSearchPage = z.infer<typeof financeCatalogSearchPageSchema>
export type FinanceCatalogEntry = z.infer<typeof financeCatalogEntrySchema>
export type FinanceCategoryGroup = z.infer<typeof financeCategoryGroupSchema>
export type FinanceCatalogEntryInput = z.infer<typeof financeCatalogEntryInputSchema>
export type FinanceCatalogEntryEdit = z.infer<typeof financeCatalogEntryEditSchema>
export type FinanceCatalogLinkInput = z.infer<typeof financeCatalogLinkInputSchema>

export const financeCatalogRecentSchema = z.strictObject({
  expense: z.array(catalogValue),
  merchant: z.array(catalogValue),
})

export type FinanceCatalogRecent = z.infer<typeof financeCatalogRecentSchema>
