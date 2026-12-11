import { z } from 'zod'

export const financeFilterOptionsSchema = z.strictObject({
  expense: z.array(z.string()),
  income: z.array(z.string()),
  review: z.array(z.enum(['expense', 'income'])),
})

export const financeTotalsSchema = z.strictObject({
  income: z.string().regex(/^\d+$/),
  expense: z.string().regex(/^\d+$/),
  count: z.number().int().nonnegative(),
})

const month = z.string().regex(/^\d{4}-\d{2}$/)
const tripMonth = z.strictObject({
  tripId: z.uuid(),
  month,
  expense: financeTotalsSchema.shape.expense,
  count: financeTotalsSchema.shape.count,
})
export type FinanceTripMonth = z.infer<typeof tripMonth>

export const financeMonthlyReportSchema = z.strictObject({
  months: z.array(financeTotalsSchema.extend({ month })),
  trips: z.array(tripMonth),
  tagBreakdown: z
    .array(
      z.strictObject({
        category: z.string().nullable(),
        expense: financeTotalsSchema.shape.expense,
      })
    )
    .optional(),
})

export type FinanceMonthlyReport = z.infer<typeof financeMonthlyReportSchema>
export type FinanceFilterOptions = z.infer<typeof financeFilterOptionsSchema>
export type FinanceTotals = z.infer<typeof financeTotalsSchema>
