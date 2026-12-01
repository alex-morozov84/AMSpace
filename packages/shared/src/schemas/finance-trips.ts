import { z } from 'zod'

export const financeTripSchema = z.strictObject({
  id: z.uuid(),
  name: z.string().trim().min(1).max(80),
  start: z.iso.date(),
  end: z.iso.date(),
  note: z.string().trim().max(2000),
})

export const financeSaveTripSchema = financeTripSchema.refine(({ start, end }) => start <= end)

export const financeTripListSchema = z.strictObject({
  items: z.array(financeTripSchema.extend({ expenseMinor: z.string().regex(/^\d+$/) })),
})

export type FinanceTrip = z.infer<typeof financeTripSchema>
export type FinanceTripList = z.infer<typeof financeTripListSchema>
