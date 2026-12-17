import type { FinanceIncomeReport } from '@amcore/shared'

export type IncomeMonthRow = {
  month: string
  categoryId: string
  amount: bigint
  count: bigint
}

export type DeductionRow = { categoryId: string | null; amount: bigint }

function sum(values: Iterable<bigint>): bigint {
  let total = 0n
  for (const value of values) total += value
  return total
}

// Tie order is independent of database row order and locale.
export function incomeShares(
  gross: ReadonlyMap<string, bigint>,
  deduction: bigint,
  base: bigint
): Map<string, bigint> {
  if (!base || !deduction) return new Map<string, bigint>()
  const shares = [...gross].map(([id, amount]) => ({
    id,
    amount: (deduction * amount) / base,
    remainder: (deduction * amount) % base,
  }))
  const remaining = Number(deduction - sum(shares.map(({ amount }) => amount)))
  shares.sort((a, b) => {
    if (a.remainder !== b.remainder) return a.remainder > b.remainder ? -1 : 1
    return a.id < b.id ? -1 : 1
  })
  return new Map(
    shares.map(({ id, amount }, index) => [id, amount + (index < remaining ? 1n : 0n)])
  )
}

export function financeMonthlyAverage(amount: bigint, months: number): string | null {
  if (!months) return null
  const divisor = BigInt(months)
  const absolute = amount < 0n ? -amount : amount
  const rounded = (absolute * 2n + divisor) / (divisor * 2n)
  return String(amount < 0n ? -rounded : rounded)
}

function summarizeIncome(
  months: string[],
  rows: IncomeMonthRow[],
  categoryId?: string
): {
  gross: Map<string, bigint>
  months: FinanceIncomeReport['months']
} {
  const gross = new Map<string, bigint>()
  const plot = new Map(months.map((month) => [month, { amount: 0n, count: 0n }]))
  for (const row of rows) {
    gross.set(row.categoryId, (gross.get(row.categoryId) ?? 0n) + row.amount)
    if (categoryId && row.categoryId !== categoryId) continue
    const bucket = plot.get(row.month)!
    bucket.amount += row.amount
    bucket.count += row.count
  }
  return {
    gross,
    months: [...plot].map(([month, { amount, count }]) => ({
      month,
      grossMinor: String(amount),
      count: Number(count),
    })),
  }
}

export function calculateFinanceIncome(
  months: string[],
  income: IncomeMonthRow[],
  deductions: DeductionRow[],
  categoryId?: string
): Pick<FinanceIncomeReport, 'months' | 'monthCount' | 'totals' | 'allocation'> {
  const plot = summarizeIncome(months, income, categoryId)
  const base = sum(plot.gross.values())
  const groupDeduction = sum(
    deductions.filter((row) => row.categoryId === null).map((row) => row.amount)
  )
  const shares = categoryId ? incomeShares(plot.gross, groupDeduction, base) : undefined
  const applied = categoryId ? (shares?.get(categoryId) ?? 0n) : groupDeduction
  const direct = sum(
    deductions
      .filter((row) => row.categoryId !== null && (!categoryId || row.categoryId === categoryId))
      .map((row) => row.amount)
  )
  const gross = categoryId ? (plot.gross.get(categoryId) ?? 0n) : base
  const net = gross - direct - applied
  return {
    monthCount: months.length,
    months: plot.months,
    totals: {
      grossMinor: String(gross),
      directDeductionMinor: String(direct),
      groupDeductionMinor: String(applied),
      unallocatedDeductionMinor: String(!categoryId && !base ? groupDeduction : 0n),
      netMinor: String(net),
      averageGrossMinor: financeMonthlyAverage(gross, months.length),
      averageNetMinor: financeMonthlyAverage(net, months.length),
    },
    allocation: categoryId
      ? {
          calculated: base > 0n && groupDeduction > 0n,
          groupGrossMinor: String(base),
          groupDeductionMinor: String(groupDeduction),
          shareMinor: String(applied),
        }
      : null,
  }
}
