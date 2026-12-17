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
