import type { FinanceFilterOptions, FinanceOperationFilters } from '@amcore/shared'

import { type Filters, journalFilters, monthInterval } from './filters'
import { moscowInstant, moscowMinute } from './journal-api'

export function currentJournalFilters(): Filters {
  return { ...journalFilters(), interval: monthInterval(moscowMinute(new Date()).slice(0, 7)) }
}

export function asOperationFilters(filters: Filters): FinanceOperationFilters {
  const { from, to } = filters.interval
  const categories = filters.categories.filter((name) => name !== 'needsReview')
  const after = from
    ? new Date(Date.parse(moscowInstant(from + 'T00:00')) - 1).toISOString()
    : undefined
  return {
    after,
    query: filters.query || undefined,
    through: to ? moscowInstant(to + 'T23:59').replace(/:00\.000Z$/, ':59.999Z') : undefined,
    kind: filters.kind === 'income' || filters.kind === 'expense' ? filters.kind : undefined,
    accountId: filters.account || undefined,
    tripId:
      filters.trips && !['only', 'without'].includes(filters.trips) ? filters.trips : undefined,
    tag: filters.tags?.length ? filters.tags : undefined,
    category: categories.length ? categories : undefined,
    review: filters.categories.includes('needsReview') ? 'true' : undefined,
    tripScope:
      filters.trips === 'only' ? 'with' : filters.trips === 'without' ? 'without' : undefined,
  }
}

export function filterCategories(
  options: FinanceFilterOptions | undefined,
  kind: string
): string[] {
  if (!options) return []
  const categories =
    kind === 'income' || kind === 'expense'
      ? options[kind]
      : [...new Set([...options.expense, ...options.income])]
  return options.review.some((entry) => !kind || entry === kind)
    ? [...categories, 'needsReview']
    : categories
}
