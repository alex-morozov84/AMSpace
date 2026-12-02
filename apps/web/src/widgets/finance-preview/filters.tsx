import { useId, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { SlidersHorizontal } from 'lucide-react'

import { Button } from '@/shared/ui/button'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'

import { FieldSelect, MultiPicker } from './controls'
import { type DateInterval as Interval, RangeField } from './date-fields'
import {
  categoryLabel,
  currentMoment,
  dateLabel,
  type Operation,
  sampleCafe,
  type Trip,
  tripLabel,
} from './model'
export type Filters = {
  period: string
  interval: Interval
  customRange?: Interval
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
  availableCategories,
  currentMonth,
  trips,
  presentation = 'inline',
}: {
  rows: Operation[]
  accounts: { id: string; name: string }[]
  value: Filters
  change: (value: Filters) => void
  report?: boolean
  availableCategories?: string[]
  currentMonth?: string
  trips?: Trip[]
  presentation?: 'inline' | 'period' | 'panel'
}) {
  const t = useTranslations('financePreview')
  const locale = useLocale()
  const id = useId()
  const [expanded, setExpanded] = useState(false)
  const activeCount = [
    value.period !== 'today',
    value.kind,
    value.categories.length,
    value.trips,
    value.account,
  ].filter(Boolean).length
  const categories = [
    ...new Set(
      availableCategories ??
        rows.filter((row) => !value.kind || row.kind === value.kind).map(categoryLabel)
    ),
  ].sort()
  const thisMonth = currentMonth ?? currentMoment().slice(0, 7)
  const periods = rows.map((row) => row.at.slice(0, report ? 4 : 7))
  if (report) periods.push(thisMonth.slice(0, 4))
  const months = [...new Set(periods)].sort().reverse()
  function setPeriod(period: string) {
    let interval: Interval = value.interval
    if (period === 'all') interval = {}
    else if (period === 'days' && value.customRange) interval = value.customRange
    else if (period === 'month' || period === 'today') interval = monthInterval(thisMonth)
    else if (period.length === 4 && period !== 'days')
      interval = { from: period + '-01-01', to: period + '-12-31' }
    else if (period.length === 7) interval = monthInterval(period)
    change({ ...value, period, interval })
  }
  const periodControl = (
    <FieldSelect
      label={t('period')}
      value={value.period}
      change={setPeriod}
      items={[
        { value: 'today', label: t('thisMonth') },
        { value: 'all', label: t('allTime') },
        ...months
          .filter((key) => key !== thisMonth || value.period === key)
          .map((key) => ({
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
  )
  const periodFields = (
    <>
      {value.period === 'month' && (
        <MonthFields
          initial={value.interval.from?.slice(0, 7) ?? thisMonth}
          apply={(month) => change({ ...value, interval: monthInterval(month) })}
        />
      )}
      {value.period === 'days' && (
        <RangeField
          value={value.customRange}
          apply={(interval) => change({ ...value, interval, customRange: interval })}
        />
      )}
    </>
  )
  if (presentation === 'period')
    return (
      <div className="space-y-2">
        {periodControl}
        {periodFields}
      </div>
    )
  return (
    <div>
      {presentation === 'inline' && (
        <Button
          variant="outline"
          className="h-11 w-full justify-start sm:hidden"
          aria-expanded={expanded}
          aria-controls={id}
          onClick={() => setExpanded((current) => !current)}
        >
          <SlidersHorizontal aria-hidden="true" />
          {activeCount ? t('activeFilters', { count: activeCount }) : t('filters')}
        </Button>
      )}
      <div
        id={id}
        className={
          presentation === 'panel'
            ? undefined
            : expanded
              ? 'mt-3 space-y-3 sm:mt-0'
              : 'hidden space-y-3 sm:block'
        }
      >
        <div
          className={
            presentation === 'panel'
              ? 'grid gap-3 sm:grid-cols-2'
              : 'grid grid-cols-2 gap-2 lg:grid-cols-5'
          }
        >
          {presentation === 'inline' && periodControl}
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
              ...(trips?.map((trip) => ({ value: trip.id, label: tripLabel(trip, locale) })) ?? []),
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
        {presentation === 'inline' && periodFields}
      </div>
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
export function periodText(value: Filters, locale: string, allTime: string) {
  const { from, to } = value.interval
  return from && to ? dateLabel(from, locale) + ' - ' + dateLabel(to, locale) : allTime
}
