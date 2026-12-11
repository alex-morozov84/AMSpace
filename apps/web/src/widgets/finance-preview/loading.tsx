import { useTranslations } from 'next-intl'

import { Card } from '@/shared/ui/card'
import { DataTableSurface } from '@/shared/ui/data-table-surface'
import { Skeleton } from '@/shared/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table'
import { Tabs, TabsContent } from '@/shared/ui/tabs'

import { BalanceSkeleton } from './balance-loading'
import { JournalToolbar } from './journal-toolbar'
import { FinanceNavigation } from './navigation'
import { defaultReportFilters, ReportControls } from './report-controls'
import { currentJournalFilters } from './server-filters'
import { TripListHeader } from './trip-list-header'
import { useFinancePanel } from './use-finance-panel'

export const journalSurface =
  'max-sm:-mx-4 max-sm:rounded-none max-sm:border-x-0 max-sm:shadow-none'

export const journalCard =
  'gap-4 p-4 sm:gap-6 sm:p-6 max-sm:has-[>[data-journal-surface]:last-child]:overflow-clip max-sm:has-[>[data-journal-surface]:last-child]:pb-0 max-sm:[&>[data-journal-surface]:last-child]:border-b-0'

const rows = [0, 1, 2]

export function JournalColumnHeadings() {
  const t = useTranslations('financePreview')

  return (
    <TableHeader>
      <TableRow>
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

export function FinanceLoading() {
  const [panel] = useFinancePanel()

  return (
    <div className="max-sm:-mx-2">
      <section className="space-y-4 pb-[calc(8rem+env(safe-area-inset-bottom))] sm:pb-20">
        <Tabs value={panel} className="gap-4">
          <FinanceNavigation panel={panel} />
          <TabsContent value="catalogPrototype" aria-busy="true">
            <Skeleton className="mx-auto h-64 w-full max-w-3xl" />
          </TabsContent>
          <TabsContent value="operations" className="space-y-4" aria-busy="true">
            <MetricsSkeleton />
            <Card className={journalCard}>
              <JournalToolbar
                rows={[]}
                accounts={[]}
                value={currentJournalFilters()}
                change={() => undefined}
              />
              <JournalSkeleton />
            </Card>
          </TabsContent>
          <TabsContent value="trips" aria-busy="true">
            <TripsSkeleton />
          </TabsContent>
          <TabsContent value="reports" aria-busy="true">
            <Card className="p-4 sm:p-6">
              <ReportControls value={defaultReportFilters()} />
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

export function ReportSkeleton() {
  return (
    <div aria-hidden="true" className="flex gap-1 overflow-x-auto pb-1">
      {Array.from({ length: 12 }, (_, month) => (
        <div
          key={month}
          className="flex min-w-8 flex-1 flex-col items-center justify-end gap-1 px-1 py-1.5"
        >
          <div className="flex h-24 items-end">
            <Skeleton className={month % 2 ? 'h-12 w-4' : 'h-20 w-4'} />
          </div>
          <Skeleton className="h-4 w-6" />
        </div>
      ))}
    </div>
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
