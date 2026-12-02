import { Card } from '@/shared/ui/card'
import { DataTableSurface } from '@/shared/ui/data-table-surface'
import { Skeleton } from '@/shared/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table'

export const journalSurface =
  'max-sm:-mx-4 max-sm:rounded-none max-sm:border-x-0 max-sm:shadow-none'

const columns = ['', '', 'hidden md:table-cell', 'hidden md:table-cell', 'text-end']
const rows = [0, 1, 2]

export function JournalSkeleton({ inset }: { inset?: boolean }) {
  return (
    <DataTableSurface aria-hidden="true" className={inset ? undefined : journalSurface}>
      <Table>
        <TableHeader>
          <TableRow>
            {columns.map((className, index) => (
              <TableHead key={index} className={className}>
                <Skeleton className="inline-block h-3 w-12" />
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={row} className="h-14">
              {columns.map((className, index) => (
                <TableCell key={index} className={className}>
                  {index === 1 ? (
                    <div className="space-y-1">
                      <Skeleton className="h-4 w-20 sm:w-36" />
                      <Skeleton className="h-3 w-14 sm:w-24" />
                    </div>
                  ) : (
                    <Skeleton className="inline-block h-4 w-12 sm:w-16" />
                  )}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </DataTableSurface>
  )
}

export function MetricsSkeleton() {
  return (
    <div aria-hidden="true" className="grid grid-cols-3 gap-2">
      {rows.map((row) => (
        <Card key={row} className="gap-1 p-3 sm:p-5">
          <Skeleton className="h-4 w-12" />
          <Skeleton className="h-5 w-16 max-w-full sm:h-8 sm:w-24" />
        </Card>
      ))}
    </div>
  )
}

export function FinanceLoading() {
  return (
    <div aria-hidden="true" className="finance-preview space-y-4 max-sm:-mx-2">
      <div className="flex items-center justify-between max-sm:hidden">
        <Skeleton className="h-9 w-36" />
        <Skeleton className="h-8 w-40" />
      </div>
      <div className="flex w-fit gap-2 max-sm:fixed max-sm:inset-x-0 max-sm:bottom-0 max-sm:z-30 max-sm:h-[calc(3.75rem+env(safe-area-inset-bottom))] max-sm:w-full max-sm:justify-around max-sm:border-t max-sm:bg-background max-sm:pt-4">
        {[0, 1, 2, 3].map((tab) => (
          <Skeleton key={tab} className="size-5 sm:h-8 sm:w-20" />
        ))}
      </div>
      <Skeleton className="fixed right-4 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-30 size-14 rounded-2xl sm:hidden" />
      <MetricsSkeleton />
      <Card className="p-4 sm:p-6">
        <div className="flex items-center justify-between gap-2">
          <Skeleton className="h-7 w-24" />
          <div className="flex gap-2">
            <Skeleton className="h-8 w-16" />
            <Skeleton className="h-8 w-20" />
          </div>
        </div>
        <Skeleton className="h-11 w-full sm:hidden" />
        <div className="hidden grid-cols-2 gap-2 sm:grid lg:grid-cols-5">
          {[0, 1, 2, 3, 4].map((field) => (
            <div key={field} className="space-y-1.5">
              <Skeleton className="h-4 w-16" />
              <Skeleton className="h-8 w-full" />
            </div>
          ))}
        </div>
        <JournalSkeleton />
      </Card>
    </div>
  )
}

export function TripsSkeleton() {
  return (
    <Card aria-hidden="true" className="p-4 sm:p-6">
      <div className="flex items-center justify-between gap-2">
        <Skeleton className="h-7 w-24" />
        <Skeleton className="h-8 w-28" />
      </div>
      <div className="grid gap-2">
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
