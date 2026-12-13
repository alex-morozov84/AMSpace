import { expect, it } from 'vitest'

import { financeSnapshotSchema } from './finance-balances'

const accountId = 'c0d0412f-e647-4485-b58f-99295e0c3f6b'
const snapshot = {
  id: '550e8400-e29b-41d4-a716-446655440000',
  capturedAt: '2026-11-30T09:00:00.000Z',
  note: null,
}

it('keeps zero and negative balances and rejects missing, fractional or duplicate balances', () => {
  for (const amountMinor of [0, -250]) {
    expect(
      financeSnapshotSchema.safeParse({ ...snapshot, balances: [{ accountId, amountMinor }] })
        .success
    ).toBe(true)
  }
  for (const balances of [
    [],
    [{ accountId }],
    [{ accountId, amountMinor: 1.5 }],
    [
      { accountId, amountMinor: 0 },
      { accountId, amountMinor: 1 },
    ],
  ]) {
    expect(financeSnapshotSchema.safeParse({ ...snapshot, balances }).success).toBe(false)
  }
})

import { accountChangeSchema, managedAccountSchema } from './finance-accounts'

it('accepts a deposit forecast without admitting card details or reversed dates', () => {
  const deposit = {
    id: accountId,
    name: 'Savings',
    accountType: 'deposit',
    allowIncome: true,
    allowExpense: false,
    archived: false,
    details: { opened: '2026-03-15', ends: '2026-09-15', principal: '500000', maturity: '540329' },
  }
  expect(managedAccountSchema.parse(deposit)).toEqual(deposit)
  for (const extra of [
    { ends: '2026-01-01' },
    { lastFour: '1234' },
    { cardNumber: '<number>' },
    { pin: '<secret>' },
    { principal: '0.101' },
  ]) {
    expect(
      managedAccountSchema.safeParse({ ...deposit, details: { ...deposit.details, ...extra } })
        .success
    ).toBe(false)
  }
  expect(
    accountChangeSchema.safeParse({
      revision: '0'.repeat(64),
      change: { account: deposit, groups: [null], accounts: [accountId] },
    }).success
  ).toBe(false)
})
