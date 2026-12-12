import { useTranslations } from 'next-intl'
import type { FinanceMonthlyReport } from '@amcore/shared'

import type { Filters } from './filters'
import type { Operation } from './model'

export const monthSlot = 'h-auto min-w-11 flex-1 flex-col justify-end gap-1 px-1 py-1.5 text-xs'
export const barGroup = 'flex h-24 w-full max-w-16 items-end justify-center gap-1'

export function monthKeys(
  { from, to }: Filters['interval'],
  rows: Operation[] = [],
  aggregate?: FinanceMonthlyReport['months']
) {
  const available = aggregate?.map(({ month }) => month) ?? rows.map((row) => row.at.slice(0, 7))
  if (!from || !to) return [...new Set(available)].sort()
  const cursor = new Date(from.slice(0, 7) + '-01T00:00Z')
  const keys: string[] = []
  while (cursor.toISOString().slice(0, 7) <= to.slice(0, 7)) {
    keys.push(cursor.toISOString().slice(0, 7))
    if (keys.length === 120) return [...new Set(available)].sort()
    cursor.setUTCMonth(cursor.getUTCMonth() + 1)
  }
  return keys
}

export function useReportSeries(selected: string) {
  const t = useTranslations('financePreview')
  const series = [
    { kind: 'income', label: t('incomes'), color: 'text-chart-2' },
    { kind: 'expense', label: t('expenses'), color: 'text-chart-1' },
  ] as const
  return series.filter(({ kind }) => !selected || kind === selected)
}

export function ReportLegend({ series }: { series: ReturnType<typeof useReportSeries> }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
      {series.map(({ kind, label, color }) => (
        <li key={kind} className="flex items-center gap-2">
          <svg viewBox="0 0 12 12" className={'size-3 ' + color} aria-hidden="true">
            <rect width="12" height="12" rx="2" fill="currentColor" />
          </svg>
          {label}
        </li>
      ))}
    </ul>
  )
}
