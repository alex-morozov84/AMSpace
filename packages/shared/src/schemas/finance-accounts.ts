import { z } from 'zod'

import {
  financeAccountGroupSchema,
  financeAccountSchema,
  financeBalancesSchema,
} from './finance-balances'

const label = z.string().trim().min(1).max(100)
const money = z.string().regex(/^\d{1,12}(?:\.\d{1,2})?$/)
const day = z.string().regex(/^(?:[1-9]|[12]\d|3[01])$/)
const properties = z
  .strictObject({
    note: z.string().trim().max(500),
    bank: label,
    holder: label,
    network: label,
    broker: label,
    bic: z.string().regex(/^\d{9}$/),
    lastFour: z.string().regex(/^\d{4}$/),
    rate: z.string().regex(/^\d{1,3}(?:\.\d{1,4})?$/),
    limit: money,
    principal: money,
    maturity: money,
    grace: z.string().regex(/^\d{1,4}$/),
    billingDay: day,
    dueDay: day,
    opened: z.iso.date(),
    ends: z.iso.date(),
    basis: z.enum(['daily', 'minimum']),
    payout: z.enum(['daily', 'monthly']),
    investmentKind: z.enum(['brokerage', 'iis']),
  })
  .partial()

export type AccountProperty = keyof z.infer<typeof properties>
const card = ['bank', 'network', 'holder', 'lastFour'] as const
export const accountProperties = {
  debit: card,
  credit: [...card, 'limit', 'rate', 'grace', 'billingDay', 'dueDay'],
  current: ['bank', 'holder', 'bic', 'opened'],
  savings: ['bank', 'holder', 'rate', 'basis', 'payout', 'opened'],
  deposit: ['bank', 'holder', 'principal', 'rate', 'opened', 'ends', 'maturity'],
  cash: [],
  wallet: ['network', 'holder'],
  investment: ['broker', 'holder', 'investmentKind', 'opened'],
  other: [],
} as const satisfies Record<string, readonly AccountProperty[]>
export type FinanceAccountType = keyof typeof accountProperties
export const accountTypes = Object.keys(accountProperties) as FinanceAccountType[]

export const managedAccountSchema = financeAccountSchema
  .extend({
    accountType: z.enum(accountTypes),
    favorite: z.boolean().optional(),
    includeInTotal: z.boolean().optional(),
    freeMoneyOverride: z.boolean().nullable().optional(),
    allowExpense: z.boolean(),
    allowIncome: z.boolean(),
    details: properties,
  })
  .refine(({ details, accountType }) => {
    const allowed: readonly string[] = accountProperties[accountType]
    return Object.keys(details).every((key) => key === 'note' || allowed.includes(key))
  })
  .refine(({ details }) => !details.opened || !details.ends || details.ends >= details.opened, {
    path: ['details', 'ends'],
  })

const revision = z.string().length(64)
export const accountDirectorySchema = financeBalancesSchema.extend({
  accounts: z.array(managedAccountSchema),
  groups: z.array(financeAccountGroupSchema),
  ungroupedAt: z.number().int().nonnegative(),
  revision,
})
export const accountChangeSchema = z.strictObject({
  revision,
  change: z.union([
    z.strictObject({ account: managedAccountSchema }),
    z.strictObject({ group: financeAccountGroupSchema }),
    z.strictObject({ groups: z.array(z.uuid().nullable()), accounts: z.array(z.uuid()) }),
  ]),
})
export type ManagedAccount = z.infer<typeof managedAccountSchema>
export type AccountDirectory = z.infer<typeof accountDirectorySchema>
export type AccountChange = z.infer<typeof accountChangeSchema>

export function includesFreeMoney(account: ManagedAccount) {
  return (
    account.includeInTotal !== false &&
    (account.freeMoneyOverride ??
      !['deposit', 'investment', 'credit'].includes(account.accountType))
  )
}
