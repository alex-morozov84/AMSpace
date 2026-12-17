import type { FinanceIncomeReportQuery } from '@amcore/shared'

import { type Filters, journalFilters } from './filters'
import { moscowMinute } from './journal-api'
import type { ReportBounds } from './reconciliation'
import { asOperationFilters, currentJournalFilters } from './server-filters'

export type ReportAccountScope = FinanceIncomeReportQuery['accountScope']

export function defaultReportFilters(): Filters {
  const year = moscowMinute(new Date()).slice(0, 4)
  return {
    ...currentJournalFilters(),
    period: year,
    interval: { from: year + '-01-01', to: year + '-12-31' },
  }
}

export function reportRange({ after, through }: ReportBounds) {
  const interval = {
    from: moscowMinute(new Date(after)).slice(0, 10),
    to: moscowMinute(new Date(through)).slice(0, 10),
  }
  return { ...journalFilters(), period: 'days', interval, customRange: interval }
}

export function incomeReportDateRange({ from, to }: Required<Filters['interval']>): ReportBounds {
  const { after, through } = asOperationFilters({ ...journalFilters(), interval: { from, to } })
  return { after: after!, through: through! }
}

export function initialIncomeReportScope(bounds?: ReportBounds) {
  const { from, to } = defaultReportFilters().interval
  return {
    ...(bounds ?? incomeReportDateRange({ from: from!, to: to! })),
    accountScope: bounds ? ('reconciliation' as const) : ('all' as const),
  }
}

export function reportOperationSearch(
  filters: Filters,
  bounds?: ReportBounds,
  accountScope: ReportAccountScope = bounds ? 'reconciliation' : 'all'
) {
  const search = asOperationFilters(filters)
  if (accountScope === 'reconciliation') search.reconciliation = 'true'
  if (bounds) {
    if (!search.after || Date.parse(search.after) < Date.parse(bounds.after))
      search.after = bounds.after
    if (!search.through || Date.parse(search.through) > Date.parse(bounds.through))
      search.through = bounds.through
  }
  return search
}
