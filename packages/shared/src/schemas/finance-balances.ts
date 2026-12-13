import { z } from 'zod'

export const financeAccountSchema = z.strictObject({
  id: z.uuid(),
  name: z.string().trim().min(1).max(80),
  archived: z.boolean(),
  groupId: z.uuid().nullable().optional(),
})

export const financeAccountGroupSchema = financeAccountSchema.pick({ id: true, name: true })

const balanceSchema = z.strictObject({
  accountId: z.uuid(),
  amountMinor: z.number().int(),
  groupId: z.uuid().nullable().optional(),
})

const balancesSchema = z
  .array(balanceSchema)
  .min(1)
  .max(250)
  .refine(
    (balances) => new Set(balances.map((balance) => balance.accountId)).size === balances.length
  )
  .refine((balances) => {
    if (!balances.every(({ amountMinor }) => Number.isSafeInteger(amountMinor))) return false
    const total = balances.reduce((sum, balance) => sum + BigInt(balance.amountMinor), 0n)
    return Number.isSafeInteger(Number(total))
  })

export const financeSnapshotSchema = z.strictObject({
  id: z.uuid(),
  capturedAt: z.iso.datetime({ offset: true, precision: 3 }),
  note: z.string().trim().max(2000).nullable(),
  balances: balancesSchema,
})

export const financeBalancesSchema = z.strictObject({
  accounts: z.array(financeAccountSchema),
  groups: z.array(financeAccountGroupSchema).optional(),
  snapshots: z.array(financeSnapshotSchema),
})

export type FinanceAccount = z.infer<typeof financeAccountSchema>
export type FinanceAccountGroup = z.infer<typeof financeAccountGroupSchema>
export type FinanceSnapshot = z.infer<typeof financeSnapshotSchema>
export type FinanceBalances = z.infer<typeof financeBalancesSchema>

export const financeComparisonQuerySchema = z.strictObject({
  start: z.uuid(),
  end: z.uuid(),
  intervals: z.literal('true').optional(),
})

const integerText = z.string().regex(/^-?\d+$/)
export const financeComparisonSchema = z.strictObject({
  changeMinor: integerText,
  incomeMinor: integerText,
  expenseMinor: integerText,
  differenceMinor: integerText,
  accountsChanged: z.boolean(),
  operationCount: z.number().int().nonnegative(),
  intervals: z
    .array(z.strictObject({ start: z.uuid(), end: z.uuid(), differenceMinor: integerText }))
    .optional(),
})

export type FinanceComparison = z.infer<typeof financeComparisonSchema>
