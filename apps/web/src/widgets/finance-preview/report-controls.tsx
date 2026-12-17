import type { QueryOwner } from '@/shared/api/query-session'

import type { Filters } from './filters'
import { moscowMinute } from './journal-api'
import { JournalToolbar } from './journal-toolbar'
import type { Account, Trip } from './model'
import { defaultReportFilters } from './report-period'
import type { filterCategories } from './server-filters'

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
      defaultPeriod={defaultReportFilters().period}
      reset={change ? () => change(defaultReportFilters()) : undefined}
      currentMonth={moscowMinute(new Date()).slice(0, 7)}
      categories={availableCategories}
      tagOwner={tagOwner}
      trips={trips}
      report
    />
  )
}
