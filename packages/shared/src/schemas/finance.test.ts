import { describe, expect, it } from 'vitest'

import { financeCreateOperationSchema, financeOperationListQuerySchema } from './finance'

const input = {
  id: '550e8400-e29b-41d4-a716-446655440000',
  kind: 'expense',
  occurredAt: '2026-11-30T23:59:00.000+03:00',
  amountMinor: 1234,
  currency: 'RUB',
  category: null,
  needsReview: true,
  merchant: null,
  description: null,
  note: null,
}

describe('finance contracts', () => {
  it('accepts integer kopecks and an exact time', () => {
    expect(financeCreateOperationSchema.parse(input)).toEqual(input)
  })

  it('rejects invalid money, a missing time zone, and client-supplied ownership', () => {
    for (const patch of [
      { amountMinor: -100 },
      { amountMinor: 12.34 },
      { amountMinor: Number.MAX_SAFE_INTEGER + 1 },
      { occurredAt: '2026-11-30T23:59:00.000' },
      { ownerId: 'another-user' },
    ]) {
      expect(financeCreateOperationSchema.safeParse({ ...input, ...patch }).success).toBe(false)
    }
  })

  it('requires both parts of a pagination cursor', () => {
    expect(financeOperationListQuerySchema.safeParse({ before: input.occurredAt }).success).toBe(
      false
    )
    expect(
      financeOperationListQuerySchema.parse({ before: input.occurredAt, beforeId: input.id })
    ).toEqual({ before: input.occurredAt, beforeId: input.id })
  })
})
