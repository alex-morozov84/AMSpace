import type { QueryOwner } from '@/shared/api/query-session'

import type { Filters } from './filters'
import { moscowMinute } from './journal-api'
import { JournalToolbar } from './journal-toolbar'
import type { Account, Trip } from './model'
import { currentJournalFilters, type filterCategories } from './server-filters'

export function defaultReportFilters(): Filters {
  const year = moscowMinute(new Date()).slice(0, 4)
  return {
    ...currentJournalFilters(),
    period: year,
    interval: { from: year + '-01-01', to: year + '-12-31' },
  }
}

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
