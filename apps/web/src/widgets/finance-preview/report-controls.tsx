import type { QueryOwner } from '@/shared/api/query-session'

import { type Filters, journalFilters } from './filters'
import { moscowMinute } from './journal-api'
import { JournalToolbar } from './journal-toolbar'
import type { Account, Trip } from './model'
import type { ReportBounds } from './reconciliation'
import { defaultReportFilters } from './report-period'
import type { filterCategories } from './server-filters'

export { defaultReportFilters } from './report-period'

export function ReportControls({
  value,
  change,
  accounts = [],
  trips = [],
  availableCategories,
  tagOwner,
}: {
  value: Filters
  change?: (filters: Filters) => void
  accounts?: Account[]
  trips?: Trip[]
  tagOwner?: QueryOwner
  availableCategories?: (kind: string) => ReturnType<typeof filterCategories>
}) {
  return (
    <JournalToolbar
      rows={[]}
      accounts={accounts}
      value={value}
      change={change ?? (() => undefined)}
      reset={change ? () => change(defaultReportFilters()) : undefined}
      currentMonth={moscowMinute(new Date()).slice(0, 7)}
      categories={availableCategories}
      tagOwner={tagOwner}
      trips={trips}
      report
    />
  )
}

export function reportRange({ after, through }: ReportBounds) {
  const interval = {
    from: moscowMinute(new Date(after)).slice(0, 10),
    to: moscowMinute(new Date(through)).slice(0, 10),
  }
  return { ...journalFilters(), period: 'days', interval, customRange: interval }
}
