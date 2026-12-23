import { useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import type { FinanceFilterOptions, FinanceOperationList, FinanceTripMonth } from '@amcore/shared'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'

import { retryRateLimitedRead } from '@/shared/api/query-client'
import type { QueryOwner } from '@/shared/api/query-session'
import { ApiErrorAlert } from '@/shared/ui/api-error-alert'
import { Button } from '@/shared/ui/button'
import { Skeleton } from '@/shared/ui/skeleton'

import { exactMoney } from './exact-money'
import { type Filters, journalFilters, monthInterval } from './filters'
import { JournalTable } from './journal'
import {
  asJournalRow,
  financeKey,
  listOperations,
  loadMonthlyReport,
  moscowInstant,
  moscowMinute,
} from './journal-api'
import { FinanceResetButton, JournalFilterPanel } from './journal-toolbar'
import { JournalSkeleton, ReportSkeleton } from './loading'
import type { Account, Operation, Trip } from './model'
import type { ReportBounds } from './reconciliation'
import { reportRange } from './report-controls'
import type { ReportAccountScope } from './report-period'
import { MonthlyReport } from './reports'
import { asOperationFilters, filterCategories } from './server-filters'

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
  scope,
}: Props & {
  options?: FinanceFilterOptions
  scope: ReportBounds & { accountScope: ReportAccountScope }
}) {
  const t = useTranslations('financePreview')
  const [detail, setDetail] = useState(journalFilters)
  const exact = currentFlowBounds(scope)
  const filterAccounts = scope.accountScope === 'reconciliation'
  const filters = reportRange({
    ...exact,
    after: new Date(Date.parse(exact.after) + 1).toISOString(),
  })
  const detailFilters = { ...detail, interval: filters.interval }
  const hasPeriod = Date.parse(exact.after) < Date.parse(exact.through)
  const search = reportSearch(filters, exact, filterAccounts)
  const detailCount = [
    detail.kind,
    detail.categories.length,
    detail.tags?.length,
    detail.trips,
    detail.account,
  ].filter(Boolean).length
  const detailSearch = reportSearch(detailFilters, exact, filterAccounts)
  const key = [...financeKey(owner), 'operations', 'monthly']
  const report = useQuery({
    queryKey: [...key, search],
    enabled: hasPeriod,
    queryFn: ({ signal }) => loadMonthlyReport(owner, search, signal),
  })
  const detailReport = useQuery({
    queryKey: [...key, detailSearch],
    enabled: hasPeriod && detailCount > 0,
    queryFn: ({ signal }) => loadMonthlyReport(owner, detailSearch, signal),
  })
  const months = hasPeriod ? report.data?.months : undefined
  const pending = hasPeriod && report.isPending

  return (
    <>
      <span role="status" className="sr-only">
        {pending ? t('incomeReport.loadingReport') : ''}
      </span>
      <section className="space-y-4" aria-busy={pending}>
        {!hasPeriod && (
          <p className="text-sm text-muted-foreground">{t('incomeReport.emptyPeriod')}</p>
        )}
        {report.isError && (
          <div className="space-y-2">
            {report.data && <p role="status">{t('incomeReport.staleReport')}</p>}
            <ApiErrorAlert error={report.error} />
            <Button type="button" variant="outline" onClick={() => void report.refetch()}>
              {t('retryJournal')}
            </Button>
          </div>
        )}
        {(pending || months) && <CashFlowTotals months={months} />}
        {pending && <ReportSkeleton filters={filters} cashFlow />}
        {months && report.data && (
          <MonthlyReport
            rows={[]}
            filters={filters}
            accounts={accounts}
            trips={trips}
            edit={edit}
            aggregate={months}
            detail={(month) => (
              <>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="me-auto text-sm font-medium">{t('incomeReport.detailFilters')}</h3>
                  <JournalFilterPanel
                    rows={[]}
                    accounts={accounts}
                    trips={trips}
                    categories={(kind) => filterCategories(options, kind)}
                    tagOwner={owner}
                    value={detail}
                    change={setDetail}
                    count={detailCount}
                    disabled={false}
                    report
                  />
                  {!!detailCount && (
                    <FinanceResetButton reset={() => setDetail(journalFilters())} />
                  )}
                </div>
                {Boolean(detail.tags?.length) && <FlowTagBreakdown report={detailReport} />}
                <MonthOperations
                  bounds={exact}
                  filterAccounts={filterAccounts}
                  owner={owner}
                  filters={detailFilters}
                  filterTag={(id) => setDetail({ ...detail, tags: [id] })}
                  month={month}
                  tripGroups={(detailCount ? detailReport.data : report.data)?.trips}
                  accounts={accounts}
                  trips={trips}
                  edit={edit}
                />
              </>
            )}
          />
        )}
      </section>
    </>
  )
}

function FlowTagBreakdown({
  report,
}: {
  report: {
    isPending: boolean
    data?: Awaited<ReturnType<typeof loadMonthlyReport>>
    error: unknown
  }
}) {
  const t = useTranslations('financePreview')
  const locale = useLocale()
  const items = report.data?.tagBreakdown ?? []
  return (
    <section className="space-y-2 border-t pt-4" aria-busy={report.isPending}>
      <h3 className="font-semibold">{t('incomeReport.tagBreakdownPeriod')}</h3>
      <ApiErrorAlert error={report.error} />
      {report.isPending && <Skeleton className="h-6 w-40" />}
      <dl className="divide-y">
        {items.map(({ category, expense }) => (
          <div key={category ?? ''} className="flex items-start justify-between gap-3 py-2">
            <dt className="min-w-0 wrap-anywhere">{category ?? t('tags.uncategorized')}</dt>
            <dd className="shrink-0">{exactMoney(BigInt(expense), locale)}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

function currentFlowBounds(bounds: ReportBounds): ReportBounds {
  const [year, month] = moscowMinute(new Date()).slice(0, 7).split('-').map(Number)
  const next = new Date(Date.UTC(year!, month!, 1)).toISOString().slice(0, 10)
  const cutoff = Date.parse(moscowInstant(next + 'T00:00')) - 1
  return {
    after: bounds.after,
    through: new Date(Math.min(Date.parse(bounds.through), cutoff)).toISOString(),
  }
}

function CashFlowTotals({ months }: { months?: { income: string; expense: string }[] }) {
  const t = useTranslations('financePreview')
  const locale = useLocale()
  const income = (months ?? []).reduce((sum, month) => sum + BigInt(month.income), BigInt(0))
  const expense = (months ?? []).reduce((sum, month) => sum + BigInt(month.expense), BigInt(0))
  return (
    <dl
      aria-hidden={!months || undefined}
      className="grid grid-cols-2 gap-3 border-y py-4 sm:grid-cols-3"
    >
      {(
        [
          [t('incomeReport.incomes'), income],
          [t('expenses'), expense],
          [t('net'), income - expense],
        ] as const
      ).map(([label, amount]) => (
        <div key={label} className="min-w-0">
          <dt className="text-sm text-muted-foreground">{label}</dt>
          <dd className="text-lg font-semibold wrap-anywhere tabular-nums">
            {months ? exactMoney(amount, locale) : <Skeleton className="h-7 w-24 max-w-full" />}
          </dd>
        </div>
      ))}
    </dl>
  )
}

function reportSearch(filters: Filters, bounds?: ReportBounds, filterAccounts = true) {
  const search = asOperationFilters(filters)
  if (bounds) {
    if (filterAccounts) search.reconciliation = 'true'
    if (!search.after || Date.parse(search.after) < Date.parse(bounds.after))
      search.after = bounds.after
    if (!search.through || Date.parse(search.through) > Date.parse(bounds.through))
      search.through = bounds.through
  }
  return search
}

export function MonthOperations({
  bounds: exactBounds,
  filterAccounts,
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
  filterAccounts?: boolean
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
  const search = reportSearch({ ...filters, interval: { from, to } }, exactBounds, filterAccounts)
  if (tripId) search.tripId = tripId
  const rows = useInfiniteQuery({
    queryKey: [...financeKey(owner), 'operations', 'month-rows', search],
    retry: retryRateLimitedRead,
    initialPageParam: null as FinanceOperationList['next'],
    queryFn: ({ pageParam, signal }) => listOperations(owner, pageParam, signal, search),
    getNextPageParam: (last) => last.next,
  })
  const pageError = rows.isFetchNextPageError
  const reload = () => void rows.refetch()
  const loadMore = () => void rows.fetchNextPage({ cancelRefetch: false })
  const loaded = rows.data?.pages.flatMap(({ items }) => items) ?? []
  const operations = [...new Map(loaded.map((item) => [item.id, item])).values()].map(asJournalRow)
  return (
    <>
      {rows.isError && (
        <div className="space-y-2">
          {rows.data && !pageError && <p role="status">{t('incomeReport.staleReport')}</p>}
          <ApiErrorAlert error={rows.error} />
          {!pageError && (
            <Button type="button" variant="outline" disabled={rows.isFetching} onClick={reload}>
              {t('retryJournal')}
            </Button>
          )}
        </div>
      )}
      {rows.isPending && <JournalSkeleton inset={Boolean(tripId)} />}
      {rows.data && (
        <JournalTable
          rows={operations}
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
              bounds={filterAccounts === undefined ? undefined : exactBounds}
              filterAccounts={filterAccounts}
              month={month}
              accounts={accounts}
              trips={trips}
              edit={edit}
              tripId={trip.id}
            />
          )}
        />
      )}
      {rows.hasNextPage && (
        <Button variant="outline" disabled={rows.isFetching} onClick={loadMore}>
          {t(pageError ? 'retryJournal' : 'loadMoreJournal')}
        </Button>
      )}
    </>
  )
}
