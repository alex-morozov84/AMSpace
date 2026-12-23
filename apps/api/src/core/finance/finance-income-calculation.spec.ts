import {
  calculateFinanceIncome,
  financeMonthlyAverage,
  incomeShares,
} from './finance-income-calculation.js'
import { financeIncomePeriod } from './finance-income-period.js'

it.each([
  [1n, 2, '1'],
  [-1n, 2, '-1'],
  [-1n, 3, '0'],
  [0n, 0, null],
])('rounds %s over %i months once, with ties away from zero', (amount, months, expected) => {
  expect(financeMonthlyAverage(amount, months)).toBe(expected)
})

it('assigns leftover kopecks in stable ID order without losing integer precision', () => {
  const gross = 9_007_199_254_740_999n
  const deduction = 9_007_199_254_740_997n
  const shares = incomeShares(
    new Map([
      ['b', gross],
      ['a', gross],
    ]),
    deduction,
    gross * 2n
  )
  expect([...shares]).toEqual([
    ['a', 4_503_599_627_370_499n],
    ['b', 4_503_599_627_370_498n],
  ])
})

it('uses the entire period, leaves direct deductions intact and counts empty months', () => {
  const months = ['2026-01', '2026-02', '2026-03']
  const income = [
    { month: '2026-01', categoryId: 'a', amount: 60_000_000n, count: 1n },
    { month: '2026-03', categoryId: 'b', amount: 30_000_000n, count: 1n },
  ]
  const deductions = [{ categoryId: null, amount: 5_400_000n }]
  const projected = calculateFinanceIncome(months, income, deductions, 'b')
  expect(projected.totals).toMatchObject({
    grossMinor: '30000000',
    groupDeductionMinor: '1800000',
    netMinor: '28200000',
  })
  expect(projected.months[1]).toEqual({ month: '2026-02', grossMinor: '0', count: 0 })
  expect(
    calculateFinanceIncome(months, income, [...deductions, { categoryId: 'b', amount: 100n }], 'b')
      .totals
  ).toMatchObject({
    directDeductionMinor: '100',
    groupDeductionMinor: '1800000',
    netMinor: '28199900',
  })
  expect(calculateFinanceIncome(months, income, deductions, 'a').totals.netMinor).toBe('56400000')
})

it('charges an unallocated payment once to the group and keeps a direct project deduction', () => {
  const months = ['2026-04']
  const deductions = [
    { categoryId: null, amount: 3600000n },
    { categoryId: 'b', amount: 50n },
  ]
  expect(calculateFinanceIncome(months, [], deductions).totals).toMatchObject({
    netMinor: '-3600050',
    unallocatedDeductionMinor: '3600000',
  })
  expect(calculateFinanceIncome(months, [], deductions, 'b')).toMatchObject({
    allocation: { calculated: false, shareMinor: '0' },
    totals: { netMinor: '-50', directDeductionMinor: '50', unallocatedDeductionMinor: '0' },
  })
})

it('starts at the first included Moscow instant and excludes future months', () => {
  const now = new Date('2026-06-15T00:00:00.000Z')
  const after = '2025-12-31T20:59:59.999Z'
  expect(financeIncomePeriod({ after, through: '2027-01-01T00:00:00.000Z' }, now)).toEqual({
    months: ['2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06'],
    futureMonth: '2026-07',
  })
  expect(
    financeIncomePeriod({ after, through: '2026-06-15T00:00:00.000Z' }, new Date(after)).months
  ).toEqual([])
  expect(() => financeIncomePeriod({ after, through: '2037-01-01T00:00:00.000Z' }, now)).toThrow()
})
