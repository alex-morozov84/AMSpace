import { useTranslations } from 'next-intl'

import { Card } from '@/shared/ui/card'
import { DataTableSurface } from '@/shared/ui/data-table-surface'
import { Skeleton } from '@/shared/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table'
import { Tabs, TabsContent } from '@/shared/ui/tabs'

import { BalanceSkeleton } from './balance-loading'
import { CatalogSkeleton } from './catalog-loading'
import type { Filters } from './filters'
import { FinanceNavigation } from './navigation'
import { journalCard, OperationsLayout } from './operations-layout'
import { barGroup, monthKeys, monthSlot, ReportLegend, useReportSeries } from './report-chart'
import { TripListHeader } from './trip-list-header'
import { useFinancePanel } from './use-finance-panel'

export const journalSurface =
  'max-sm:-mx-4 max-sm:rounded-none max-sm:border-x-0 max-sm:shadow-none'

const rows = [0, 1, 2]

export function JournalColumnHeadings() {
  const t = useTranslations('financePreview')

  return (
    <TableHeader>
      <TableRow className="bg-muted hover:bg-muted [&>th]:font-semibold">
        <TableHead className="hidden md:table-cell">{t('date')}</TableHead>
        <TableHead>{t('operation')}</TableHead>
        <TableHead className="hidden md:table-cell">{t('category')}</TableHead>
        <TableHead className="hidden md:table-cell">{t('files')}</TableHead>
        <TableHead className="text-end">{t('sum')}</TableHead>
        <TableHead className="hidden w-12 md:table-cell">
          <span className="sr-only">{t('editOperation')}</span>
        </TableHead>
      </TableRow>
    </TableHeader>
  )
}

export function JournalSkeleton({ inset }: { inset?: boolean }) {
  return (
    <DataTableSurface
      aria-hidden="true"
      data-journal-surface={inset ? undefined : true}
      className={inset ? undefined : journalSurface}
    >
      <Table>
        <JournalColumnHeadings />
        <TableBody>
          {rows.map((row) => (
            <TableRow key={row}>
              <TableCell className="hidden md:table-cell">
                <div className="space-y-1">
                  <Skeleton className="h-4 w-16" />
                  <Skeleton className="h-3 w-9" />
                </div>
              </TableCell>
              <TableCell className="min-w-0">
                <div className="space-y-1 px-1">
                  <Skeleton className="h-3 w-20 md:hidden" />
                  <Skeleton className="h-4 w-28 max-w-full sm:w-36" />
                  <Skeleton className="h-3 w-16 md:hidden" />
                </div>
              </TableCell>
              <TableCell className="hidden md:table-cell">
                <Skeleton className="h-4 w-20" />
              </TableCell>
              <TableCell className="hidden md:table-cell">
                <div className="flex items-center gap-1">
                  <Skeleton className="h-7 w-9 rounded-lg" />
                  <Skeleton className="h-7 w-9 rounded-lg" />
                </div>
              </TableCell>
              <TableCell className="text-end">
                <div className="inline-flex items-center gap-1">
                  <Skeleton className="h-4 w-16" />
                  <Skeleton className="size-4 md:hidden" />
                </div>
              </TableCell>
              <TableCell className="hidden w-12 text-end md:table-cell">
                <Skeleton className="ms-auto size-7 rounded-lg" />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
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
        <Tabs value={panel} className="gap-4">
          <FinanceNavigation panel={panel} />
          <TabsContent value="catalogPrototype" aria-busy="true">
            <CatalogSkeleton />
          </TabsContent>
          <TabsContent value="operations" aria-busy="true">
            <OperationsLayout metrics={<MetricsSkeleton />} toolbar={<ToolbarSkeleton />}>
              <JournalSkeleton />
            </OperationsLayout>
          </TabsContent>
          <TabsContent value="trips" aria-busy="true">
            <TripsSkeleton />
          </TabsContent>
          <TabsContent value="reports" aria-busy="true">
            <Card className={journalCard}>
              <ToolbarSkeleton report />
              <ReportSkeleton />
            </Card>
          </TabsContent>
          <TabsContent value="balance" aria-busy="true">
            <BalanceSkeleton />
          </TabsContent>
        </Tabs>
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
