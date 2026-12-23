import type { FinanceIncomeReport, FinanceIncomeReportQuery } from '@amcore/shared'

import {
  calculateFinanceIncome,
  type DeductionRow,
  financeMonthlyAverage,
  type IncomeMonthRow,
} from './finance-income-calculation.js'

export type IncomeProject = {
  id: string
  groupId: string | null
  categoryGroup: { name: string } | null
}

type Breakdown = NonNullable<FinanceIncomeReport['allocationByGroup']>
type Calculation = Pick<
  FinanceIncomeReport,
  'months' | 'monthCount' | 'totals' | 'allocation' | 'allocationByGroup'
>

function byGroup<Row extends { groupId?: string | null }>(rows: Row[]): Map<string | null, Row[]> {
  const groups = new Map<string | null, Row[]>()
  for (const row of rows) {
    const key = row.groupId ?? null
    const group = groups.get(key)
    if (group) group.push(row)
    else groups.set(key, [row])
  }
  return groups
}

function selectionFor(
  scope: FinanceIncomeReportQuery,
  catalog: IncomeProject[]
): {
  whole: (id: string | null) => boolean
  selected: Map<string | null, IncomeProject[]>
  singleProject: IncomeProject | undefined
} {
  const groups = new Set(scope.groupIds?.toLowerCase().split(','))
  const projects = new Set(scope.categoryIds?.toLowerCase().split(','))
  const exclusions = new Set(scope.excludedCategoryIds?.toLowerCase().split(','))
  const all = !groups.size && !projects.size
  const restrictedGroups = new Set<string>()
  for (const project of catalog) {
    if (project.groupId && exclusions.has(project.id) && !projects.has(project.id))
      restrictedGroups.add(project.groupId)
  }
  const whole = (id: string | null): boolean =>
    all || (id !== null && groups.has(id) && !restrictedGroups.has(id))
  const includes = (id: string, group: string | null): boolean =>
    projects.has(id) || (group !== null && groups.has(group) && !exclusions.has(id))
  const selected = catalog.filter(
    (project) => !whole(project.groupId) && includes(project.id, project.groupId)
  )

  return {
    whole,
    selected: byGroup(selected),
    singleProject:
      selected.length === 1 && [...groups].every((id) => !whole(id)) ? selected[0] : undefined,
  }
}

export function calculateSelectedIncome(
  scope: FinanceIncomeReportQuery,
  months: string[],
  income: IncomeMonthRow[],
  deductions: DeductionRow[],
  catalog: IncomeProject[]
): Calculation {
  const selection = selectionFor(scope, catalog)
  const earnings = byGroup(income)
  const expenses = byGroup(deductions)
  const report: Calculation = calculateFinanceIncome(months, [], [])
  const breakdown: Breakdown = []
  let gross = 0n
  let direct = 0n
  let applied = 0n
  let unallocated = 0n
  for (const id of new Set([
    ...earnings.keys(),
    ...expenses.keys(),
    ...selection.selected.keys(),
  ])) {
    const entries = selection.selected.get(id) ?? []
    const whole = selection.whole(id)
    if (!whole && !entries.length) continue

    const ids = new Set(entries.map((entry) => entry.id))
    const part = calculateFinanceIncome(
      months,
      earnings.get(id) ?? [],
      expenses.get(id) ?? [],
      undefined,
      whole ? undefined : (project) => ids.has(project)
    )
    if (id !== null && part.allocation) {
      if (selection.singleProject?.groupId === id) report.allocation = part.allocation
      else if (part.allocation.groupDeductionMinor !== '0') {
        breakdown.push({
          ...part.allocation,
          groupId: id,
          groupName: entries[0]!.categoryGroup!.name,
          selectedGrossMinor: part.totals.grossMinor,
        })
      }
    }
    gross += BigInt(part.totals.grossMinor)
    direct += BigInt(part.totals.directDeductionMinor)
    applied += BigInt(part.totals.groupDeductionMinor)
    unallocated += BigInt(part.totals.unallocatedDeductionMinor)
    for (const [index, entry] of part.months.entries()) {
      const bucket = report.months[index]!
      bucket.grossMinor = String(BigInt(bucket.grossMinor) + BigInt(entry.grossMinor))
      bucket.count += entry.count
    }
  }
  const net = gross - direct - applied
  report.totals = {
    grossMinor: String(gross),
    directDeductionMinor: String(direct),
    groupDeductionMinor: String(applied),
    unallocatedDeductionMinor: String(unallocated),
    netMinor: String(net),
    averageGrossMinor: financeMonthlyAverage(gross, months.length),
    averageNetMinor: financeMonthlyAverage(net, months.length),
  }
  if (breakdown.length)
    report.allocationByGroup = breakdown.sort((a, b) => a.groupId.localeCompare(b.groupId))
  return report
}
