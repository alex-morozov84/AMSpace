import { useState } from 'react'
import { useTranslations } from 'next-intl'
import type { FinanceFilterOptions, FinanceOperationList, FinanceTripMonth } from '@amcore/shared'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'

import type { QueryOwner } from '@/shared/api/query-session'
import { ApiErrorAlert } from '@/shared/ui/api-error-alert'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'

import { FilterBar, type Filters, monthInterval } from './filters'
import { JournalTable } from './journal'
import {
  asJournalRow,
  financeKey,
  listOperations,
  loadMonthlyReport,
  moscowMinute,
} from './journal-api'
import { JournalSkeleton, ReportSkeleton } from './loading'
import type { Account, Operation, Trip } from './model'
import { MonthlyReport } from './reports'
import { asOperationFilters, currentJournalFilters, filterCategories } from './server-filters'
import { useStoredFileDownload } from './stored-file-download'

type Props = {
  owner: QueryOwner
  accounts: Account[]
  trips: Trip[]
  edit: (row: Operation) => void
}

export function ServerReports({
  owner,
  accounts,
  trips,
  edit,
  options,
}: Props & { options?: FinanceFilterOptions }) {
  const t = useTranslations('financePreview')
  const [filters, setFilters] = useState<Filters>(() => {
    const year = moscowMinute(new Date()).slice(0, 4)
    return {
      ...currentJournalFilters(),
      period: year,
      interval: { from: year + '-01-01', to: year + '-12-31' },
      kind: 'expense',
    }
  })
  const search = asOperationFilters(filters)
  const report = useQuery({
    queryKey: [...financeKey(owner), 'operations', 'monthly', search],
    queryFn: ({ signal }) => loadMonthlyReport(owner, search, signal),
    retry: false,
  })
  return (
    <Card className="p-4 sm:p-6">
      <h2 className="text-lg font-semibold">{t('monthly')}</h2>
      <FilterBar
        rows={[]}
        accounts={accounts}
        value={filters}
        change={setFilters}
        currentMonth={moscowMinute(new Date()).slice(0, 7)}
        availableCategories={filterCategories(options, filters.kind)}
        trips={trips}
        report
      />
      {report.isError && <ApiErrorAlert error={report.error} />}
      {report.isPending && <ReportSkeleton />}
      {report.data && (
        <MonthlyReport
          rows={[]}
          filters={filters}
          accounts={accounts}
          trips={trips}
          edit={edit}
          aggregate={report.data.months}
          detail={(month) => (
            <MonthOperations
              owner={owner}
              filters={filters}
              month={month}
              tripGroups={report.data.trips}
              accounts={accounts}
              trips={trips}
              edit={edit}
            />
          )}
        />
      )}
    </Card>
  )
}

export function MonthOperations({
  owner,
  filters,
  month,
  accounts,
  trips,
  edit,
  tripId,
  tripGroups,
}: Props & { filters: Filters; month: string; tripId?: string; tripGroups?: FinanceTripMonth[] }) {
  const t = useTranslations('financePreview')
  const openStoredFile = useStoredFileDownload(owner)
  const bounds = monthInterval(month)
  const from =
    filters.interval.from && filters.interval.from > bounds.from!
      ? filters.interval.from
      : bounds.from
  const to =
    filters.interval.to && filters.interval.to < bounds.to! ? filters.interval.to : bounds.to
  const search = asOperationFilters({ ...filters, interval: { from, to } })
  if (tripId) search.tripId = tripId
  const rows = useInfiniteQuery({
    queryKey: [...financeKey(owner), 'operations', 'month-rows', search],
    initialPageParam: null as FinanceOperationList['next'],
    queryFn: ({ pageParam, signal }) => listOperations(owner, pageParam, signal, search),
    getNextPageParam: (last) => last.next,
    retry: false,
  })
  if (rows.isError) return <ApiErrorAlert error={rows.error} />
  if (!rows.data) return <JournalSkeleton inset={Boolean(tripId)} />
  return (
    <>
      <JournalTable
        rows={rows.data.pages.flatMap(({ items }) => items.map(asJournalRow))}
        accounts={accounts}
        trips={trips}
        edit={edit}
        group={!tripId && Boolean(tripGroups)}
        tripGroups={tripGroups}
        inset={Boolean(tripId)}
        openStoredFile={openStoredFile}
        tripDetail={(trip) => (
          <MonthOperations
            owner={owner}
            filters={filters}
            month={month}
            accounts={accounts}
            trips={trips}
            edit={edit}
            tripId={trip.id}
          />
        )}
      />
      {rows.hasNextPage && (
        <Button
          variant="outline"
          disabled={rows.isFetchingNextPage}
          onClick={() => void rows.fetchNextPage()}
        >
          {t('loadMoreJournal')}
        </Button>
      )}
    </>
  )
}
