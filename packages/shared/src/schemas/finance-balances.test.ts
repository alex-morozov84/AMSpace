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
