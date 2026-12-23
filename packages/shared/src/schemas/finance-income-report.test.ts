import { describe, expect, it } from 'vitest'

import {
  financeDeductionLinkCommandSchema,
  financeIncomeReportOperationsQuerySchema,
} from './finance-income-report'

const id = '68b30c2f-144e-45c5-8535-e3b9cbb9850a'
const query = {
  groupId: id,
  accountScope: 'reconciliation',
  after: '2026-01-01T00:00:00.000+03:00',
  through: '2026-06-15T18:00:00.000+03:00',
  month: '2026-03',
}

describe('finance income report request boundaries', () => {
  it('validates month, ordered milliseconds and paired cursor fields', () => {
    expect(financeIncomeReportOperationsQuerySchema.safeParse(query).success).toBe(true)
    for (const change of [{ month: '2026-13' }, { through: query.after }, { beforeId: id }]) {
      expect(
        financeIncomeReportOperationsQuerySchema.safeParse({ ...query, ...change }).success
      ).toBe(false)
    }
  })

  it('requires an observed target and acknowledgement when removing a link', () => {
    const command = { expenseCategoryId: id, target: null, expectedTarget: { kind: 'group', id } }
    expect(financeDeductionLinkCommandSchema.safeParse(command).success).toBe(false)
    expect(
      financeDeductionLinkCommandSchema.safeParse({ ...command, acknowledgeRecalculation: true })
        .success
    ).toBe(true)
  })
})
