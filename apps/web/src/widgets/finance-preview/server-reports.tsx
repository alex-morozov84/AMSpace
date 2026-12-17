import { useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import type { FinanceFilterOptions, FinanceOperationList, FinanceTripMonth } from '@amcore/shared'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'

import type { QueryOwner } from '@/shared/api/query-session'
import { ApiErrorAlert } from '@/shared/ui/api-error-alert'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'

import { exactMoney } from './exact-money'
import { type Filters, monthInterval } from './filters'
import { JournalTable } from './journal'
import {
  asJournalRow,
  financeKey,
  listOperations,
  loadMonthlyReport,
  moscowMinute,
} from './journal-api'
import { JournalSkeleton, ReportSkeleton } from './loading'
import { type Account, momentLabel, type Operation, type Trip } from './model'
import { journalCard } from './operations-layout'
import type { ReportBounds } from './reconciliation'
import { ReportControls } from './report-controls'
import {
  defaultReportFilters,
  type ReportAccountScope,
  reportOperationSearch,
  reportRange,
} from './report-period'
import { MonthlyReport } from './reports'
import { filterCategories } from './server-filters'

type Props = {
  owner: QueryOwner
  accounts: Account[]
  trips: Trip[]
  edit: (row: Operation) => void
}

export function ServerReports({
  initialBounds,
  owner,
  accounts,
  trips,
  edit,
  options,
}: Props & { options?: FinanceFilterOptions; initialBounds?: ReportBounds }) {
  const t = useTranslations('financePreview')
  const locale = useLocale()
  const [bounds, setBounds] = useState(initialBounds)
  const [accountScope, setAccountScope] = useState<ReportAccountScope>(
    initialBounds ? 'reconciliation' : 'all'
  )
  const [filters, setFilters] = useState(() =>
    initialBounds ? reportRange(initialBounds) : defaultReportFilters()
  )
  const search = reportOperationSearch(filters, bounds, accountScope)
  const report = useQuery({
    queryKey: [...financeKey(owner), 'operations', 'monthly', search],
    queryFn: ({ signal }) => loadMonthlyReport(owner, search, signal),
  })
  return (
    <Card className={journalCard} aria-busy={report.isPending}>
      <ReportControls
        value={filters}
        change={(next) => {
          if (
            next.period !== filters.period ||
            next.interval.from !== filters.interval.from ||
            next.interval.to !== filters.interval.to
          )
            setBounds(undefined)
          setFilters(next)
        }}
        accounts={accounts}
        trips={trips}
        availableCategories={(kind) => filterCategories(options, kind)}
        tagOwner={owner}
      />
      {accountScope === 'reconciliation' && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
          <span>
            {t('reconcile.fromReport')}
            {bounds && (
              <>
                {' '}
                · {momentLabel(moscowMinute(new Date(bounds.after)), locale)} →{' '}
                {momentLabel(moscowMinute(new Date(bounds.through)), locale)}
              </>
            )}
          </span>
          <Button
            variant="outline"
            onClick={() => {
              setBounds(undefined)
              setAccountScope('all')
              setFilters(defaultReportFilters())
            }}
          >
            {t('reconcile.reset')}
          </Button>
        </div>
      )}
      {report.isError && <ApiErrorAlert error={report.error} />}
      {report.isPending && <ReportSkeleton filters={filters} />}
      {Boolean(report.data?.tagBreakdown?.length) && (
        <section className="space-y-2 border-t pt-4">
          <h3 className="font-semibold">{t('tags.breakdown')}</h3>
          <p className="text-sm">
            {t('expenses')}{' '}
            {exactMoney(
              report.data?.tagBreakdown?.reduce(
                (total, row) => total + BigInt(row.expense),
                BigInt(0)
              ) ?? BigInt(0),
              locale
            )}
          </p>
          <dl className="divide-y">
            {report.data?.tagBreakdown?.map(({ category, expense }) => (
              <div key={category ?? ''} className="flex items-start justify-between gap-3 py-2">
                <dt className="min-w-0 wrap-anywhere">{category ?? t('tags.uncategorized')}</dt>
                <dd className="shrink-0">{exactMoney(BigInt(expense), locale)}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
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
              bounds={bounds}
              accountScope={accountScope}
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
  bounds: exactBounds,
  accountScope,
  owner,
  filters,
  month,
  accounts,
  trips,
  edit,
  tripId,
  tripGroups,
  filterTag,
}: Props & {
  filters: Filters
  bounds?: ReportBounds
  accountScope?: ReportAccountScope
  month: string
  tripId?: string
  tripGroups?: FinanceTripMonth[]
  filterTag?: (id: string) => void
}) {
  const t = useTranslations('financePreview')
  const bounds = monthInterval(month)
  const from =
    filters.interval.from && filters.interval.from > bounds.from!
      ? filters.interval.from
      : bounds.from
  const to =
    filters.interval.to && filters.interval.to < bounds.to! ? filters.interval.to : bounds.to
  const search = reportOperationSearch(
    { ...filters, interval: { from, to } },
    exactBounds,
    accountScope
  )
  if (tripId) search.tripId = tripId
  const rows = useInfiniteQuery({
    queryKey: [...financeKey(owner), 'operations', 'month-rows', search],
    initialPageParam: null as FinanceOperationList['next'],
    queryFn: ({ pageParam, signal }) => listOperations(owner, pageParam, signal, search),
    getNextPageParam: (last) => last.next,
  })
  if (rows.isError) return <ApiErrorAlert error={rows.error} />
  if (!rows.data) return <JournalSkeleton inset={Boolean(tripId)} />
  return (
    <>
      <JournalTable
        rows={rows.data.pages.flatMap(({ items }) => items.map(asJournalRow))}
        accounts={accounts}
        filterTag={filterTag}
        trips={trips}
        edit={edit}
        group={!tripId && Boolean(tripGroups)}
        tripGroups={tripGroups}
        inset={Boolean(tripId)}
        attachmentOwner={owner}
        tripDetail={(trip) => (
          <MonthOperations
            owner={owner}
            filters={filters}
            bounds={exactBounds}
            accountScope={accountScope}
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
