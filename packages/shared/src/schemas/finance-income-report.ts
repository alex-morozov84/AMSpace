import { z } from 'zod'

export const FINANCE_INCOME_REPORT_MAX_MONTHS = 120
export const FINANCE_INCOME_REPORT_MAX_SELECTION_LENGTH = 4095

const instant = z.iso.datetime({ offset: true, precision: 3 })
const id = z.uuid().toLowerCase()
const ids = z
  .string()
  .max(FINANCE_INCOME_REPORT_MAX_SELECTION_LENGTH)
  .refine((value) => value.split(',').every((item) => id.safeParse(item).success))
const month = z.string().regex(/^[0-9]{4}-(0[1-9]|1[0-2])$/)
const minor = z.string().regex(/^\d+$/)
const signedMinor = z.string().regex(/^-?\d+$/)

export const financeIncomeReportQuerySchema = z
  .strictObject({
    after: instant,
    through: instant,
    accountScope: z.enum(['all', 'reconciliation']),
    groupId: id.optional(),
    categoryId: id.optional(),
    groupIds: ids.optional(),
    categoryIds: ids.optional(),
    excludedCategoryIds: ids.optional(),
  })
  .refine(({ after, through }) => Date.parse(after) < Date.parse(through))
  .refine(({ groupId, categoryId, groupIds, categoryIds, excludedCategoryIds }) =>
    groupId
      ? !groupIds && !categoryIds && !excludedCategoryIds
      : !categoryId && (!excludedCategoryIds || Boolean(groupIds))
  )

export const financeIncomeReportOperationsQuerySchema = financeIncomeReportQuerySchema
  .safeExtend({
    month,
    before: instant.optional(),
    beforeId: id.optional(),
  })
  .refine(({ before, beforeId }) => Boolean(before) === Boolean(beforeId))

const entry = z.strictObject({ id: id, name: z.string() })

const allocation = z.strictObject({
  calculated: z.boolean(),
  groupGrossMinor: minor,
  groupDeductionMinor: minor,
  shareMinor: minor,
})

export const financeIncomeReportSchema = z.strictObject({
  scope: financeIncomeReportQuerySchema,
  group: entry.nullable(),
  categories: z.array(entry.extend({ archived: z.boolean() })),
  currency: z.literal('RUB'),
  cashFlowDifference: z
    .strictObject({
      pendingIncomeMinor: minor,
      otherExpenseMinor: minor,
    })
    .optional(),
  monthCount: z.number().int().nonnegative(),
  months: z.array(
    z.strictObject({ month, grossMinor: minor, count: z.number().int().nonnegative() })
  ),
  totals: z.strictObject({
    grossMinor: minor,
    directDeductionMinor: minor,
    groupDeductionMinor: minor,
    unallocatedDeductionMinor: minor,
    netMinor: signedMinor,
    averageGrossMinor: minor.nullable(),
    averageNetMinor: signedMinor.nullable(),
  }),
  allocation: allocation.nullable(),
  allocationByGroup: z
    .array(allocation.extend({ groupId: id, groupName: z.string(), selectedGrossMinor: minor }))
    .optional(),
})

export const financeDeductionTargetSchema = z.strictObject({
  kind: z.enum(['category', 'group']),
  id: id,
})

export const financeDeductionLinkSchema = z.strictObject({
  expenseCategoryId: id,
  target: financeDeductionTargetSchema.nullable(),
})

export const financeDeductionLinksSchema = z.strictObject({
  items: z.array(
    financeDeductionLinkSchema.safeExtend({
      target: financeDeductionTargetSchema,
      targetName: z.string().optional(),
      targetGroupName: z.string().optional(),
    })
  ),
})

export const financeDeductionLinkCommandSchema = financeDeductionLinkSchema.safeExtend({
  expectedTarget: financeDeductionTargetSchema.nullable(),
  acknowledgeRecalculation: z.literal(true),
})

export type FinanceIncomeReportQuery = z.infer<typeof financeIncomeReportQuerySchema>
export type FinanceIncomeReportOperationsQuery = z.infer<
  typeof financeIncomeReportOperationsQuerySchema
>
export type FinanceIncomeReport = z.infer<typeof financeIncomeReportSchema>
export type FinanceDeductionTarget = z.infer<typeof financeDeductionTargetSchema>
export type FinanceDeductionLink = z.infer<typeof financeDeductionLinkSchema>
export type FinanceDeductionLinks = z.infer<typeof financeDeductionLinksSchema>
export type FinanceDeductionLinkCommand = z.infer<typeof financeDeductionLinkCommandSchema>
