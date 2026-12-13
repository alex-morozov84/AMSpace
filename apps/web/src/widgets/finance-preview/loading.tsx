import { useTranslations } from 'next-intl'

import { Card } from '@/shared/ui/card'
import { DataTableSurface } from '@/shared/ui/data-table-surface'
import { Skeleton } from '@/shared/ui/skeleton'

import { AccountsSkeleton, BalanceSkeleton } from './balance-loading'
import { CatalogSkeleton } from './catalog-loading'
import type { Filters } from './filters'
import { journalCard, OperationsLayout } from './operations-layout'
import { barGroup, monthKeys, monthSlot, ReportLegend, useReportSeries } from './report-chart'
import { TripListHeader } from './trip-list-header'
import { useFinancePanel } from './use-finance-panel'

export const journalSurface =
  'max-sm:-mx-4 max-sm:rounded-none max-sm:border-x-0 max-sm:shadow-none'

const rows = [0, 1, 2]

const skeletonRow =
  'grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-2 md:grid-cols-[1fr_2.4fr_1.6fr_1.4fr_1.5fr_2rem] lg:ps-5 lg:pe-4'

export function JournalSkeleton({
  inset,
  count = rows.length,
}: {
  inset?: boolean
  count?: number
}) {
  const t = useTranslations('financePreview')
  return (
    <DataTableSurface
      aria-hidden="true"
      data-journal-surface={inset ? undefined : true}
      className={inset ? undefined : journalSurface}
    >
      <div className="divide-y text-sm">
        <div className={skeletonRow + ' h-10 bg-muted font-semibold'}>
          <span className="hidden md:block">{t('date')}</span>
          <span>{t('operation')}</span>
          <span className="hidden md:block">{t('category')}</span>
          <span className="hidden md:block">{t('files')}</span>
          <span className="text-end">{t('sum')}</span>
        </div>
        {rows.slice(0, count).map((row) => (
          <div className={skeletonRow + ' min-h-16 py-2 md:min-h-14'} key={row}>
            <div className="hidden space-y-1 md:block">
              <Skeleton className="h-4 w-16" />
              <Skeleton className="h-3 w-9" />
            </div>
            <div className="space-y-1">
              <Skeleton className="h-3 w-20 md:hidden" />
              <Skeleton className="h-4 w-28 max-w-full sm:w-36" />
              <Skeleton className="h-3 w-16 md:hidden" />
            </div>
            <Skeleton className="hidden h-4 w-20 md:block" />
            <div className="hidden gap-1 md:flex">
              <Skeleton className="h-7 w-9 rounded-lg" />
              <Skeleton className="h-7 w-9 rounded-lg" />
            </div>
            <div className="flex items-center justify-end gap-1">
              <Skeleton className="h-4 w-16" />
              <Skeleton className="size-4 md:hidden" />
            </div>
            <Skeleton className="ms-auto hidden size-7 rounded-lg md:block" />
          </div>
        ))}
      </div>
    </DataTableSurface>
  )
}

export function MetricsSkeleton() {
  const t = useTranslations('financePreview')

  return (
    <div aria-busy="true" className="grid grid-cols-3 gap-2">
      {(['incomes', 'expenses', 'net'] as const).map((label) => (
        <Card key={label} className="gap-1 p-3 sm:p-5">
          <span className="text-xs text-muted-foreground">{t(label)}</span>
          <Skeleton aria-hidden="true" className="h-5 w-16 max-w-full sm:h-8 sm:w-24" />
        </Card>
      ))}
    </div>
  )
}

// Keep search, filters and their data hooks out of the initial finance bundle.
function ToolbarSkeleton({ report = false }) {
  return (
    <div
      aria-hidden="true"
      className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto_auto] gap-2 sm:flex lg:flex-1"
    >
      <Skeleton className="h-11 sm:h-9 sm:w-56" />
      {!report && <Skeleton className="col-start-1 row-start-2 h-11 sm:h-9 sm:w-64" />}
      <Skeleton
        className={
          report
            ? 'col-start-2 row-start-1 size-11 sm:ms-auto sm:size-9'
            : 'col-start-2 row-start-1 size-11 sm:ms-auto sm:size-9 lg:ms-0'
        }
      />
      <Skeleton
        className={
          report
            ? 'col-start-3 row-start-2 size-11 sm:size-9'
            : 'col-start-3 row-start-1 size-11 sm:size-9'
        }
      />
    </div>
  )
}

export function FinanceLoading() {
  const [panel] = useFinancePanel()
  const t = useTranslations('common')

  return (
    <div className="max-sm:-mx-2">
      {panel !== 'reports' && panel !== 'catalogPrototype' && (
        <span className="sr-only" role="status">
          {t('loading')}
        </span>
      )}
      <section className="space-y-4 pb-[calc(8rem+env(safe-area-inset-bottom))] sm:pb-20">
        <div aria-busy="true" className="flex flex-col gap-4">
          {panel !== 'catalogPrototype' && (
            <Skeleton
              aria-hidden="true"
              className="h-11 w-full max-sm:fixed max-sm:inset-x-0 max-sm:bottom-0 max-sm:z-30 max-sm:h-[calc(3.75rem+env(safe-area-inset-bottom))] max-sm:rounded-none"
            />
          )}
          {panel === 'catalogPrototype' && <CatalogSkeleton />}
          {panel === 'operations' && (
            <OperationsLayout metrics={<MetricsSkeleton />} toolbar={<ToolbarSkeleton />}>
              <JournalSkeleton />
            </OperationsLayout>
          )}
          {panel === 'trips' && <TripsSkeleton />}
          {panel === 'reports' && (
            <Card className={journalCard}>
              <ToolbarSkeleton report />
              <ReportSkeleton />
            </Card>
          )}
          {panel === 'accounts' && <AccountsSkeleton />}
          {panel === 'balance' && <BalanceSkeleton back />}
        </div>
      </section>
    </div>
  )
}

export function TripsSkeleton() {
  return (
    <Card className="p-4 sm:p-6">
      <TripListHeader />
      <div aria-hidden="true" className="grid gap-2">
        {rows.map((row) => (
          <div
            key={row}
            className="flex min-h-16 items-center justify-between rounded-lg border px-4 py-3"
          >
            <div className="space-y-1">
              <Skeleton className="h-4 w-28" />
              <Skeleton className="h-3 w-20" />
            </div>
            <Skeleton className="h-4 w-16" />
          </div>
        ))}
      </div>
    </Card>
  )
}

export function ReportSkeleton({ filters }: { filters?: Filters }) {
  const t = useTranslations('common')
  const series = useReportSeries(filters?.kind ?? '')
  const months = monthKeys(filters?.interval ?? {})
  return (
    <>
      <span role="status" className="sr-only">
        {t('loading')}
      </span>
      <div aria-hidden="true" className="space-y-2">
        <ReportLegend series={series} />
        <div className="flex gap-1 overflow-x-auto pb-1">
          {Array.from({ length: months.length || 12 }, (_, index) => (
            <div key={index} className={'flex items-center border border-transparent ' + monthSlot}>
              <div className={barGroup}>
                {series.map(({ kind }, i) => (
                  <Skeleton
                    key={kind}
                    className={
                      (index + i) % 2
                        ? 'h-12 min-w-0 max-w-6 flex-1'
                        : 'h-20 min-w-0 max-w-6 flex-1'
                    }
                  />
                ))}
              </div>
              <Skeleton className="h-4 w-6" />
            </div>
          ))}
        </div>
      </div>
      <div aria-hidden="true" className="space-y-2">
        <Skeleton className="h-6 w-40" />
        {filters?.kind ? <Skeleton className="h-7 w-48 max-w-full" /> : <MetricsSkeleton />}
      </div>
      <JournalSkeleton />
    </>
  )
}

export function ComparisonSkeleton() {
  return (
    <div aria-hidden="true" className="grid gap-2 sm:grid-cols-3">
      {rows.map((row) => (
        <div key={row} className="space-y-1 rounded-lg border p-3">
          <Skeleton className="h-4 w-20" />
          <Skeleton className="h-5 w-24" />
        </div>
      ))}
    </div>
  )
}
