import { useTranslations } from 'next-intl'

import { FilterBar, type Filters } from './filters'
import { moscowMinute } from './journal-api'
import type { Account, Trip } from './model'
import { currentJournalFilters, type filterCategories } from './server-filters'

export function defaultReportFilters(): Filters {
  const year = moscowMinute(new Date()).slice(0, 4)
  return {
    ...currentJournalFilters(),
    period: year,
    interval: { from: year + '-01-01', to: year + '-12-31' },
    kind: 'expense',
  }
}

export function ReportControls({
  value,
  change,
  accounts = [],
  trips = [],
  availableCategories,
}: {
  value: Filters
  change?: (filters: Filters) => void
  accounts?: Account[]
  trips?: Trip[]
  availableCategories?: ReturnType<typeof filterCategories>
}) {
  const t = useTranslations('financePreview')
  return (
    <>
      <h2 className="text-lg font-semibold">{t('monthly')}</h2>
      <fieldset disabled={!change} inert={!change} className="min-w-0">
        <FilterBar
          rows={[]}
          accounts={accounts}
          value={value}
          change={change ?? (() => undefined)}
          currentMonth={moscowMinute(new Date()).slice(0, 7)}
          availableCategories={availableCategories}
          trips={trips}
          report
        />
      </fieldset>
    </>
  )
}
