import { type ComponentProps, useEffect, useRef, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import type { FinanceMonthlyReport } from '@amcore/shared'

import { Button } from '@/shared/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui/dialog'
import { toast } from '@/shared/ui/toast'

import { exactMoney } from './exact-money'
import { type Filters, periodText } from './filters'
import { JournalTable, Metrics } from './journal'
import { totals, tripLabel } from './model'

type Props = Omit<ComponentProps<typeof JournalTable>, 'group'> & {
  filters: Filters
  aggregate?: FinanceMonthlyReport['months']
  detail?: (month: string) => React.ReactNode
}
function monthKeys(
  { from, to }: Filters['interval'],
  rows: Props['rows'],
  aggregate?: Props['aggregate']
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
export function MonthlyReport({ rows, filters, accounts, trips, edit, aggregate, detail }: Props) {
  const t = useTranslations('financePreview')
  const locale = useLocale()
  const [selected, setSelected] = useState(aggregate ? '' : '2026-10')
  const keys = monthKeys(filters.interval, rows, aggregate)
  const current = keys.includes(selected) ? selected : (aggregate?.at(-1)?.month ?? keys[0])
  const grouped = keys.map((key) => {
    const entries = rows.filter((row) => row.at.startsWith(key))
    const loaded = totals(entries)
    const exact = aggregate?.find(({ month }) => month === key)
    const income = BigInt(exact?.income ?? loaded.income)
    const expense = BigInt(exact?.expense ?? loaded.expense)
    return { key, entries, income, expense }
  })
  const series = [
    { kind: 'income', label: t('incomes'), color: 'text-chart-2' },
    { kind: 'expense', label: t('expenses'), color: 'text-chart-1' },
  ] as const
  const visibleSeries = series.filter(({ kind }) => !filters.kind || kind === filters.kind)
  const top = Math.max(
    1,
    ...grouped.flatMap((month) => visibleSeries.map(({ kind }) => Number(month[kind])))
  )
  const chart = useRef<HTMLDivElement>(null)
  const activeButton = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const viewport = chart.current
    const button = activeButton.current
    if (!viewport || !button) return
    const range = viewport.getBoundingClientRect()
    const activeRange = button.getBoundingClientRect()
    if (activeRange.right > range.right) viewport.scrollLeft += activeRange.right - range.right
    else if (activeRange.left < range.left) viewport.scrollLeft -= range.left - activeRange.left
  }, [current, keys.length])
  const labels = new Intl.DateTimeFormat(locale, {
    month: 'short',
    year: keys[0]?.slice(0, 4) !== keys.at(-1)?.slice(0, 4) ? '2-digit' : undefined,
    timeZone: 'UTC',
  })
  const monthHeading = new Intl.DateTimeFormat(locale, {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  })
  const active = grouped.find((item) => item.key === current)
  const label = (key: string) => labels.format(new Date(key + '-01T00:00Z'))
  return (
    <>
      <div className="space-y-2">
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
          {visibleSeries.map(({ kind, label, color }) => (
            <li key={kind} className="flex items-center gap-2">
              <svg viewBox="0 0 12 12" className={'size-3 ' + color} aria-hidden="true">
                <rect width="12" height="12" rx="2" fill="currentColor" />
              </svg>
              {label}
            </li>
          ))}
        </ul>
        <div ref={chart} className="flex gap-1 overflow-x-auto pb-1">
          {grouped.map((month) => (
            <Button
              key={month.key}
              ref={month.key === current ? activeButton : undefined}
              variant={month.key === current ? 'selection-soft' : 'ghost'}
              className="h-auto min-w-11 flex-1 flex-col justify-end gap-1 px-1 py-1.5 text-xs"
              aria-pressed={month.key === current}
              aria-label={[
                monthHeading.format(new Date(month.key + '-01T00:00Z')),
                ...visibleSeries.map(
                  ({ kind, label }) => label + ' ' + exactMoney(month[kind], locale)
                ),
              ].join(', ')}
              onClick={() => setSelected(month.key)}
            >
              <span
                className="flex h-24 w-full max-w-16 items-end justify-center gap-1"
                aria-hidden="true"
              >
                {visibleSeries.map(({ kind, color }) => {
                  const height = (Number(month[kind]) / top) * 100
                  return (
                    <svg
                      key={kind}
                      viewBox="0 0 12 100"
                      preserveAspectRatio="none"
                      className={'size-full min-w-0 max-w-6 flex-1 ' + color}
                    >
                      <rect
                        width="12"
                        rx="2"
                        y={100 - height}
                        height={height}
                        fill="currentColor"
                      />
                    </svg>
                  )
                })}
              </span>
              <span>{label(month.key)}</span>
            </Button>
          ))}
        </div>
      </div>
      {active && (
        <section className="space-y-2">
          <h3 className="font-semibold first-letter:uppercase">
            {monthHeading.format(new Date(active.key + '-01T00:00Z'))}
          </h3>
          {filters.kind === 'income' || filters.kind === 'expense' ? (
            <p className="flex items-baseline gap-2">
              <span className="text-sm text-muted-foreground">{t('reportTotal')}</span>
              <span className="text-lg font-semibold tabular-nums">
                {exactMoney(active[filters.kind], locale)}
              </span>
            </p>
          ) : (
            <Metrics exact={{ income: String(active.income), expense: String(active.expense) }} />
          )}
        </section>
      )}
      {detail ? (
        current && detail(current)
      ) : (
        <JournalTable
          rows={active?.entries ?? []}
          accounts={accounts}
          trips={trips}
          edit={edit}
          group
        />
      )}
    </>
  )
}
function csvCell(value: string | number | undefined) {
  if (typeof value === 'number') return String(value)
  const text = value ?? ''
  return '"' + (/^[\s]*[=+@-]/.test(text) ? "'" : '') + text.replaceAll('"', '""') + '"'
}
export function ExportDialog({
  rows,
  filters,
  accounts,
  trips,
  close,
}: Omit<Props, 'edit'> & { close: () => void }) {
  const t = useTranslations('financePreview')
  const locale = useLocale()
  const scope = [
    periodText(filters, locale, t('allTime')),
    filters.kind === 'expense' ? t('expenses') : filters.kind === 'income' ? t('incomes') : '',
    ...filters.categories.map((name) => (name === 'needsReview' ? t('needsReview') : name)),
    filters.trips === 'without'
      ? t('withoutTrips')
      : filters.trips === 'only'
        ? t('onlyTrips')
        : '',
    accounts.find((account) => account.id === filters.account)?.name,
    t('entries', { count: rows.length }),
  ]
    .filter(Boolean)
    .join(' / ')
  function csv() {
    const lines = [
      [
        t('date'),
        t('time'),
        t('type'),
        t('amount'),
        t('category'),
        t('shop'),
        t('description'),
        t('account'),
        t('trip'),
        t('note'),
      ],
      ...rows.map((row) => [
        row.at.slice(0, 10),
        row.at.slice(11),
        t(row.kind),
        row.amount / 100,
        row.category?.value || t('needsReview'),
        row.merchant?.value,
        row.description,
        accounts.find((item) => item.id === row.account)?.name,
        trips.filter((trip) => trip.id === row.trip).map((trip) => tripLabel(trip, locale))[0],
        row.note,
      ]),
    ]
    const url = URL.createObjectURL(
      new Blob(
        [
          String.fromCharCode(0xfeff) +
            lines.map((line) => line.map(csvCell).join(';')).join('\r\n'),
        ],
        {
          type: 'text/csv;charset=utf-8',
        }
      )
    )
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = 'amspace-finance-preview.csv'
    anchor.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
    close()
    toast.add({ title: t('exportStarted') })
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close()
      }}
    >
      <DialogContent closeLabel={t('close')}>
        <DialogHeader>
          <DialogTitle>{t('exportTitle')}</DialogTitle>
          <DialogDescription>{scope}</DialogDescription>
        </DialogHeader>
        <p className="text-sm text-muted-foreground">{t('exportPreview')}</p>
        <div className="grid gap-2">
          {['Excel (.xlsx)', 'PDF (.pdf)'].map((format) => (
            <Button
              key={format}
              variant="outline"
              disabled={!rows.length}
              onClick={() => toast.add({ title: t('formatPreview') })}
            >
              {format}
            </Button>
          ))}
          <Button variant="outline" disabled={!rows.length} onClick={csv}>
            CSV (.csv)
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
