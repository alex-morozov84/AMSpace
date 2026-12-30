import { useLocale, useTranslations } from 'next-intl'
import type { FinanceIncomeReport } from '@amcore/shared'
import { CheckIcon } from 'lucide-react'

import { Button } from '@/shared/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table'

import { exactMoney } from './exact-money'
import { calendarFormat } from './finance-calendar'

export function incomeMonthLabel(month: string, locale: string, short = false, includeYear = true) {
  return calendarFormat(locale, {
    month: short ? 'short' : 'long',
    year: includeYear ? (short ? '2-digit' : 'numeric') : undefined,
    timeZone: 'UTC',
  }).format(new Date(month + '-01T00:00Z'))
}

export function IncomeReportMonths({
  months,
  selected,
  select,
  operationsId,
  selectFromChart = select,
  opensDrawer,
}: {
  months: FinanceIncomeReport['months']
  selected?: string
  select: (month: string) => void
  operationsId: string
  selectFromChart?: (month: string) => void
  opensDrawer?: boolean
}) {
  const t = useTranslations('financePreview.incomeReport')
  const locale = useLocale()
  const spansYears = months[0]?.month.slice(0, 4) !== months.at(-1)?.month.slice(0, 4)
  const max = months.reduce((highest, { grossMinor }) => {
    const gross = BigInt(grossMinor)
    return gross > highest ? gross : highest
  }, BigInt(1))

  return (
    <div className="grid min-w-0 items-start gap-x-5 gap-y-3 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
      <p className="text-sm text-muted-foreground lg:col-span-2">{t('monthHelp')}</p>
      <section aria-label={t('chart')} className="min-w-0 space-y-3">
        <h3 className="text-sm font-semibold">{t('chart')}</h3>
        <div className="overflow-x-auto border-b pb-1">
          <div className="flex min-w-max items-end">
            {months.map(({ month, grossMinor }) => {
              const gross = BigInt(grossMinor)
              const height =
                gross === BigInt(0) ? 0 : Math.max(1, Number((gross * BigInt(100)) / max))
              const active = selected === month
              const label = incomeMonthLabel(month, locale, true, spansYears)
              return (
                <Button
                  key={month}
                  variant={active ? 'selection-soft' : 'ghost'}
                  aria-label={t('selectMonth', {
                    month: label,
                    amount: exactMoney(gross, locale),
                  })}
                  aria-haspopup={opensDrawer ? 'dialog' : undefined}
                  aria-pressed={active}
                  aria-description={incomeMonthLabel(month, locale)}
                  aria-controls={operationsId}
                  className="h-auto min-w-11 flex-1 flex-col justify-end gap-1 px-0.5 pt-3 pb-2 text-xs"
                  data-income-chart-month={month}
                  onClick={() => selectFromChart(month)}
                >
                  <span className="h-24 w-1/2 max-w-10 text-chart-2 sm:h-36">
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 16 100"
                      preserveAspectRatio="none"
                      className="size-full"
                    >
                      <rect
                        y={100 - height}
                        width="16"
                        height={height}
                        rx="2"
                        fill="currentColor"
                      />
                    </svg>
                  </span>
                  <span>{label}</span>
                  <SelectedMonthMark active={active} />
                </Button>
              )
            })}
          </div>
        </div>
        {(months.length > 6 || (spansYears && months.length > 4)) && (
          <p
            className={
              months.length <= 12
                ? 'text-xs text-muted-foreground lg:hidden'
                : 'text-xs text-muted-foreground'
            }
          >
            {t('scrollChart')}
          </p>
        )}
      </section>
      <section aria-label={t('monthTable')} className="min-w-0 space-y-3">
        <h3 className="text-sm font-semibold">{t('monthTable')}</h3>
        <div className="max-h-80 overflow-y-auto border-y">
          <Table aria-label={t('monthTable')}>
            <TableHeader>
              <TableRow>
                <TableHead scope="col">{t('month')}</TableHead>
                <TableHead scope="col" className="text-end">
                  {t('gross')}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {months.map(({ month, grossMinor }) => {
                const active = selected === month
                return (
                  <TableRow
                    key={month}
                    className="cursor-pointer"
                    data-income-table-month={month}
                    data-state={active ? 'selected' : undefined}
                    onClick={() => select(month)}
                  >
                    <TableHead scope="row" className="p-0 whitespace-normal">
                      <Button
                        type="button"
                        variant={active ? 'selection-soft' : 'ghost'}
                        className="min-h-11 w-full justify-start rounded-none px-2 text-start whitespace-normal hover:underline"
                        aria-haspopup={opensDrawer ? 'dialog' : undefined}
                        aria-pressed={active}
                        aria-controls={operationsId}
                      >
                        <SelectedMonthMark active={active} />
                        {incomeMonthLabel(month, locale)}
                      </Button>
                    </TableHead>
                    <TableCell className="text-end font-medium tabular-nums">
                      {exactMoney(BigInt(grossMinor), locale)}
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </div>
      </section>
    </div>
  )
}

function SelectedMonthMark({ active }: { active: boolean }) {
  return (
    <CheckIcon
      aria-hidden="true"
      className={active ? 'size-4 text-foreground' : 'invisible size-4'}
    />
  )
}
