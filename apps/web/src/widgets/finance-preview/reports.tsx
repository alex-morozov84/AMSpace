import { type ComponentProps, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'

import { Button } from '@/shared/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui/dialog'
import { toast } from '@/shared/ui/toast'

import { type Filters, periodText } from './filters'
import { JournalTable } from './journal'
import { money, totals, tripLabel } from './model'

type Props = Omit<ComponentProps<typeof JournalTable>, 'group'> & { filters: Filters }
function monthKeys({ from, to }: Filters['interval'], rows: Props['rows']) {
  if (!from || !to) return [...new Set(rows.map((row) => row.at.slice(0, 7)))].sort()
  const cursor = new Date(from.slice(0, 7) + '-01T00:00Z')
  const keys: string[] = []
  while (cursor.toISOString().slice(0, 7) <= to.slice(0, 7)) {
    keys.push(cursor.toISOString().slice(0, 7))
    if (keys.length === 120) return [...new Set(rows.map((row) => row.at.slice(0, 7)))].sort()
    cursor.setUTCMonth(cursor.getUTCMonth() + 1)
  }
  return keys
}
export function MonthlyReport({ rows, filters, accounts, trips, edit }: Props) {
  const t = useTranslations('financePreview')
  const locale = useLocale()
  const [selected, setSelected] = useState('2026-10')
  const keys = monthKeys(filters.interval, rows)
  const current = keys.includes(selected) ? selected : keys[0]
  const grouped = keys.map((key) => {
    const entries = rows.filter((row) => row.at.startsWith(key))
    const { income, expense } = totals(entries)
    const amount =
      filters.kind === 'expense' ? expense : filters.kind === 'income' ? income : income - expense
    return { key, entries, amount }
  })
  const top = Math.max(1, ...grouped.map(({ amount }) => Math.abs(amount)))
  const labels = new Intl.DateTimeFormat(locale, {
    month: 'short',
    year: keys[0]?.slice(0, 4) !== keys.at(-1)?.slice(0, 4) ? '2-digit' : undefined,
    timeZone: 'UTC',
  })
  const active = grouped.find((item) => item.key === current)
  const label = (key: string) => labels.format(new Date(key + '-01T00:00Z'))
  return (
    <>
      <div className="flex gap-1 overflow-x-auto pb-1">
        {grouped.map(({ key, amount }) => (
          <Button
            key={key}
            variant={key === current ? 'selection-soft' : 'ghost'}
            className="h-auto min-w-8 flex-1 flex-col justify-end gap-1 px-1 py-1.5 text-xs"
            aria-pressed={key === current}
            aria-label={label(key) + ', ' + money(amount, locale)}
            onClick={() => setSelected(key)}
          >
            <svg
              viewBox="0 0 30 100"
              preserveAspectRatio="none"
              className="h-24 w-full text-chart-1"
              aria-hidden="true"
            >
              <rect
                x="5"
                width="20"
                rx="2"
                y={100 - Math.max(2, (Math.abs(amount) / top) * 100)}
                height={Math.max(2, (Math.abs(amount) / top) * 100)}
                fill="currentColor"
              />
            </svg>
            <span>{label(key)}</span>
          </Button>
        ))}
      </div>
      {active && (
        <h3 className="font-semibold">
          {[
            ...filters.categories.map((name) => (name === 'needsReview' ? t('needsReview') : name)),
            filters.trips === 'without'
              ? t('withoutTrips')
              : filters.trips === 'only'
                ? t('onlyTrips')
                : '',
            label(active.key),
            money(active.amount, locale),
          ]
            .filter(Boolean)
            .join(' / ')}
        </h3>
      )}
      <JournalTable
        rows={active?.entries ?? []}
        accounts={accounts}
        trips={trips}
        edit={edit}
        group
      />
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
