import { useId, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { SlidersHorizontal } from 'lucide-react'

import type { QueryOwner } from '@/shared/api/query-session'
import { Button } from '@/shared/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/ui/popover'

import { FieldSelect, MultiPicker } from './controls'
import { type DateInterval as Interval, RangeField } from './date-fields'
import { calendarFormat } from './finance-calendar'
import {
  categoryLabel,
  currentMoment,
  dateLabel,
  type Operation,
  sampleCafe,
  type Trip,
  tripLabel,
} from './model'
import { TagFilter } from './tag-filter'

export type Filters = {
  period: string
  interval: Interval
  customRange?: Interval
  kind: string
  categories: string[]
  query?: string
  tags?: string[]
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
  tagOwner,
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
  tagOwner?: QueryOwner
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
    value.tags?.length,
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
      compact={presentation === 'period'}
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
              : calendarFormat(locale, {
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
        <MonthPicker
          compact={presentation === 'period'}
          initial={value.interval.from?.slice(0, 7) ?? thisMonth}
          latestYear={Number(thisMonth.slice(0, 4)) + 1}
          apply={(month) => change({ ...value, interval: monthInterval(month) })}
        />
      )}
      {value.period === 'days' && (
        <RangeField
          compact={presentation === 'period'}
          value={value.customRange}
          apply={(interval) => change({ ...value, interval, customRange: interval })}
        />
      )}
    </>
  )
  if (presentation === 'period')
    return (
      <div className="grid gap-2 sm:flex">
        <div className="min-w-0 sm:w-56">{periodControl}</div>
        {value.period === 'month' || value.period === 'days' ? (
          <div className="min-w-0 sm:w-56">{periodFields}</div>
        ) : null}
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
          {tagOwner && (
            <TagFilter
              owner={tagOwner}
              values={value.tags ?? []}
              change={(tags) => change({ ...value, tags })}
            />
          )}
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

function MonthPicker({
  initial,
  apply,
  compact,
  latestYear,
}: {
  initial: string
  apply: (month: string) => void
  compact: boolean
  latestYear: number
}) {
  const t = useTranslations('financePreview')
  const locale = useLocale()
  const year = initial.slice(0, 4)
  const month = initial.slice(5)
  const displayMonth = calendarFormat(locale, {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  })
  const months = Array.from({ length: 12 }, (_, index) => {
    const value = String(index + 1).padStart(2, '0')
    return {
      value,
      label: calendarFormat(locale, { month: 'long', timeZone: 'UTC' }).format(
        new Date(year + '-' + value + '-01T00:00Z')
      ),
    }
  })
  const years = Array.from({ length: latestYear - 2019 }, (_, index) => {
    const value = String(latestYear - index)
    return { value, label: value }
  })
  const fields = (
    <div className="grid grid-cols-2 gap-2">
      <FieldSelect
        label={t('month')}
        items={months}
        value={month}
        change={(next) => apply(year + '-' + next)}
      />
      <FieldSelect
        label={t('year')}
        items={years}
        value={year}
        change={(next) => apply(next + '-' + month)}
      />
    </div>
  )
  if (!compact) return fields
  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button type="button" variant="outline" className="h-11 w-full justify-start sm:h-9" />
        }
        aria-label={t('pickMonth')}
      >
        <span className="truncate">{displayMonth.format(new Date(initial + '-01T00:00Z'))}</span>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72 max-w-[calc(100vw-2rem)] p-4">
        {fields}
      </PopoverContent>
    </Popover>
  )
}

export function periodText(value: Filters, locale: string, allTime: string) {
  const { from, to } = value.interval
  return from && to ? dateLabel(from, locale) + ' - ' + dateLabel(to, locale) : allTime
}
