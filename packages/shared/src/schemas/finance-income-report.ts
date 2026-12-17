import { z } from 'zod'

export const FINANCE_INCOME_REPORT_MAX_MONTHS = 120

const instant = z.iso.datetime({ offset: true, precision: 3 })
const id = z.uuid().toLowerCase()
const month = z.string().regex(/^[0-9]{4}-(0[1-9]|1[0-2])$/)
const minor = z.string().regex(/^\d+$/)
const signedMinor = z.string().regex(/^-?\d+$/)

export const financeIncomeReportQuerySchema = z
  .strictObject({
    after: instant,
    through: instant,
    accountScope: z.enum(['all', 'reconciliation']),
    groupId: id,
    categoryId: id.optional(),
  })
  .refine(({ after, through }) => Date.parse(after) < Date.parse(through))

export const financeIncomeReportOperationsQuerySchema = financeIncomeReportQuerySchema
  .safeExtend({
    month,
    before: instant.optional(),
    beforeId: id.optional(),
  })
  .refine(({ before, beforeId }) => Boolean(before) === Boolean(beforeId))

const entry = z.strictObject({ id: id, name: z.string() })

export const financeIncomeReportSchema = z.strictObject({
  scope: financeIncomeReportQuerySchema,
  group: entry,
  categories: z.array(entry.extend({ archived: z.boolean() })),
  currency: z.literal('RUB'),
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
  allocation: z
    .strictObject({
      calculated: z.boolean(),
      groupGrossMinor: minor,
      groupDeductionMinor: minor,
      shareMinor: minor,
    })
    .nullable(),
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
  items: z.array(financeDeductionLinkSchema.safeExtend({ target: financeDeductionTargetSchema })),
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
