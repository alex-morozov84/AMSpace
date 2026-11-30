import { useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { coerceSupportedLocale } from '@amcore/shared'

import { calendarLocales } from '@/shared/lib/calendar-locales'
import { Button } from '@/shared/ui/button'
import { Calendar } from '@/shared/ui/calendar'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/ui/popover'

import { FieldSelect, MultiPicker } from './controls'
import { categoryLabel, currentMoment, dateLabel, type Operation, sampleCafe } from './model'

type Interval = { from?: string; to?: string }
export type Filters = {
  period: string
  interval: Interval
  kind: string
  categories: string[]
  trips: string
  account: string
}

export function monthInterval(month: string): Interval {
  const [year, index] = month.split('-').map(Number)
  const day = new Date(Date.UTC(year!, index!, 0)).getUTCDate()
  return { from: month + '-01', to: month + '-' + day }
}
export const journalFilters = (): Filters => ({
  period: 'today',
  interval: monthInterval(currentMoment().slice(0, 7)),
  kind: '',
  categories: [],
  trips: '',
  account: '',
})
export const reportFilters: Filters = {
  period: '2026',
  interval: { from: '2026-01-01', to: '2026-12-31' },
  kind: 'expense',
  categories: [sampleCafe.category!.value],
  trips: 'without',
  account: '',
}

export function filterRows(rows: Operation[], filters: Filters) {
  return rows
    .filter((row) => {
      const date = row.at.slice(0, 10)
      const { from, to } = filters.interval
      return (
        (!from || date >= from) &&
        (!to || date <= to) &&
        (!filters.kind || row.kind === filters.kind) &&
        (!filters.categories.length || filters.categories.includes(categoryLabel(row))) &&
        (!filters.account || row.account === filters.account) &&
        (!filters.trips || (filters.trips === 'only' ? Boolean(row.trip) : !row.trip))
      )
    })
    .sort((a, b) => b.at.localeCompare(a.at))
}

export function FilterBar({
  rows,
  accounts,
  value,
  change,
  report,
}: {
  rows: Operation[]
  accounts: { id: string; name: string }[]
  value: Filters
  change: (value: Filters) => void
  report?: boolean
}) {
  const t = useTranslations('financePreview')
  const locale = useLocale()
  const categories = [
    ...new Set(rows.filter((row) => !value.kind || row.kind === value.kind).map(categoryLabel)),
  ].sort()
  const months = [...new Set(rows.map((row) => row.at.slice(0, report ? 4 : 7)))].sort().reverse()
  const thisMonth = currentMoment().slice(0, 7)
  function setPeriod(period: string) {
    let interval: Interval = value.interval
    if (period === 'all') interval = {}
    else if (period === 'month' || period === 'today') interval = monthInterval(thisMonth)
    else if (period.length === 4 && period !== 'days')
      interval = { from: period + '-01-01', to: period + '-12-31' }
    else if (period.length === 7) interval = monthInterval(period)
    change({ ...value, period, interval })
  }
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-5">
        <FieldSelect
          label={t('period')}
          value={value.period}
          change={setPeriod}
          items={[
            { value: 'today', label: t('thisMonth') },
            { value: 'all', label: t('allTime') },
            ...months.map((key) => ({
              value: key,
              label: report
                ? key
                : new Intl.DateTimeFormat(locale, {
                    month: 'long',
                    year: 'numeric',
                    timeZone: 'UTC',
                  }).format(new Date(key + '-01T00:00Z')),
            })),
            { value: 'month', label: t('pickMonth') },
            { value: 'days', label: t('range') },
          ]}
        />
        <FieldSelect
          label={t('type')}
          value={value.kind}
          change={(kind) => change({ ...value, kind, categories: [] })}
          items={[
            { value: '', label: t('all') },
            { value: 'expense', label: t('expenses') },
            { value: 'income', label: t('incomes') },
          ]}
        />
        <MultiPicker
          values={value.categories}
          change={(selected) => change({ ...value, categories: selected })}
          items={categories.map((name) => ({
            value: name,
            label: name === 'needsReview' ? t('needsReview') : name,
          }))}
        />
        <FieldSelect
          label={t('trips')}
          value={value.trips}
          change={(trips) => change({ ...value, trips })}
          items={[
            { value: '', label: t('all') },
            { value: 'without', label: t('withoutTrips') },
            { value: 'only', label: t('onlyTrips') },
          ]}
        />
        <FieldSelect
          label={t('account')}
          value={value.account}
          change={(account) => change({ ...value, account })}
          items={[
            { value: '', label: t('all') },
            ...accounts.map((account) => ({ value: account.id, label: account.name })),
          ]}
        />
      </div>
      {value.period === 'month' && (
        <MonthFields
          initial={value.interval.from?.slice(0, 7) ?? thisMonth}
          apply={(month) => change({ ...value, interval: monthInterval(month) })}
        />
      )}
      {value.period === 'days' && (
        <RangeFields apply={(interval) => change({ ...value, interval })} />
      )}
    </div>
  )
}

function MonthFields({ initial, apply }: { initial: string; apply: (month: string) => void }) {
  const t = useTranslations('financePreview')
  const locale = useLocale()
  const [month, setMonth] = useState(initial.slice(5))
  const [year, setYear] = useState(initial.slice(0, 4))
  const items = Array.from({ length: 12 }, (_, index) => {
    const value = String(index + 1).padStart(2, '0')
    return {
      value,
      label: new Intl.DateTimeFormat(locale, { month: 'long', timeZone: 'UTC' }).format(
        new Date('2026-' + value + '-01T00:00Z')
      ),
    }
  })
  return (
    <div className="grid max-w-sm grid-cols-2 gap-2">
      <FieldSelect
        label={t('month')}
        items={items}
        value={month}
        change={(next) => {
          setMonth(next)
          if (/^[1-9]\d{3}$/.test(year)) apply(year + '-' + next)
        }}
      />
      <Label className="grid gap-1.5">
        {t('year')}
        <Input
          inputMode="numeric"
          maxLength={4}
          value={year}
          onChange={(event) => {
            const next = event.target.value.replace(/\D/g, '')
            setYear(next)
            if (/^[1-9]\d{3}$/.test(next)) apply(next + '-' + month)
          }}
        />
      </Label>
    </div>
  )
}
function RangeFields({ apply }: { apply: (interval: Interval) => void }) {
  const t = useTranslations('financePreview')
  const locale = useLocale()
  const [range, setRange] = useState({ from: '', to: '' })
  function update(next: { from: string; to: string }) {
    setRange(next)
    if (next.from.length === 10 && next.to.length === 10 && next.from <= next.to) apply(next)
  }
  return (
    <div className="flex flex-wrap items-end gap-2">
      <Label className="grid min-w-0 gap-1.5">
        {t('from')}
        <Input
          type="date"
          value={range.from}
          onChange={(event) => update({ ...range, from: event.target.value })}
        />
      </Label>
      <Label className="grid min-w-0 gap-1.5">
        {t('to')}
        <Input
          type="date"
          value={range.to}
          onChange={(event) => update({ ...range, to: event.target.value })}
        />
      </Label>
      <Popover>
        <PopoverTrigger render={<Button variant="outline" />}>{t('calendar')}</PopoverTrigger>
        <PopoverContent className="w-auto max-w-[calc(100vw-2rem)] p-0">
          <Calendar
            mode="range"
            required
            resetOnSelect
            timeZone="UTC"
            captionLayout="dropdown"
            locale={calendarLocales[coerceSupportedLocale(locale)]}
            selected={
              range.from
                ? {
                    from: new Date(range.from + 'T00:00Z'),
                    to: range.to ? new Date(range.to + 'T00:00Z') : undefined,
                  }
                : undefined
            }
            onSelect={(next) =>
              update({
                from: next.from?.toISOString().slice(0, 10) ?? '',
                to: next.to?.toISOString().slice(0, 10) ?? '',
              })
            }
          />
        </PopoverContent>
      </Popover>
      {range.from && range.to && range.from > range.to && (
        <p className="w-full text-sm text-danger" role="alert">
          {t('invalidDates')}
        </p>
      )}
    </div>
  )
}

export function periodText(value: Filters, locale: string, allTime: string) {
  const { from, to } = value.interval
  return from && to ? dateLabel(from, locale) + ' - ' + dateLabel(to, locale) : allTime
}
