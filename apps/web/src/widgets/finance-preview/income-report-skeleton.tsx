import { useTranslations } from 'next-intl'

import { Skeleton } from '@/shared/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table'

const summaryKeys = ['averageNet', 'averageGross', 'periodNet', 'periodGross'] as const
const slots = [0, 1, 2, 3, 4, 5]
const chartHeights = ['h-6', 'h-14', 'h-10', 'h-20', 'h-12', 'h-16']

export function IncomeReportEntrySkeleton() {
  return (
    <div aria-hidden="true" inert className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          <Skeleton className="h-11 w-[4.75rem]" />
          <Skeleton className="h-11 w-[8.5rem]" />
        </div>
        <Skeleton className="h-11 w-24 sm:h-8" />
      </div>
      <div className="grid items-start gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,16rem)_minmax(0,18rem)_minmax(0,1fr)]">
        {[0, 1].map((field) => (
          <div className="space-y-1.5" key={field}>
            <Skeleton className="h-3.5 w-24 max-w-full" />
            <Skeleton className="h-11 w-full" />
          </div>
        ))}
        <div className="flex min-h-11 items-center gap-2 sm:col-span-2 lg:col-span-1 lg:mt-5">
          <Skeleton className="size-4" />
          <Skeleton className="h-4 w-44 max-w-full" />
        </div>
      </div>
      <IncomeReportSkeleton />
    </div>
  )
}

export function IncomeMonthSkeleton({ count }: { count: number }) {
  if (!count) {
    return (
      <div aria-hidden="true" className="flex min-h-24 items-center rounded-md border p-4">
        <Skeleton className="h-4 w-44 max-w-full" />
      </div>
    )
  }
  return (
    <ul aria-hidden="true" className="divide-y border-y">
      {slots.slice(0, Math.min(count, 3)).map((slot) => (
        <li key={slot} className="flex min-h-14 items-center gap-2 px-3 py-2">
          <div className="min-w-0 flex-1 space-y-1">
            <Skeleton className="h-4 w-28 max-w-full" />
            <Skeleton className="h-3 w-24 max-w-full" />
          </div>
          <Skeleton className="h-4 w-16" />
          <Skeleton className="size-4" />
        </li>
      ))}
    </ul>
  )
}

export function IncomeReportSkeleton({ count }: { count?: number }) {
  const t = useTranslations('financePreview.incomeReport')
  const months = slots.slice(0, Math.max(1, count ?? 6))
  return (
    <div aria-hidden="true" inert className="space-y-4 sm:space-y-6">
      <div className="space-y-3 border-y py-4">
        <div className="grid grid-cols-2 gap-x-3 gap-y-3 lg:grid-cols-4">
          {summaryKeys.map((key, index) => (
            <div className="min-w-0 space-y-0.5" key={key}>
              <p className="text-sm text-muted-foreground">{t(key)}</p>
              <Skeleton className={index === 0 ? 'h-7 w-24 sm:h-8' : 'h-6 w-20 sm:h-7'} />
            </div>
          ))}
        </div>
        <Skeleton className="h-5 w-72 max-w-full" />
        <div className="flex min-h-11 items-center">
          <Skeleton className="h-11 w-52 max-w-full" />
        </div>
      </div>
      <div className="grid min-w-0 items-start gap-x-5 gap-y-3 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <p className="text-sm text-muted-foreground lg:col-span-2">{t('monthHelp')}</p>
        <section className="min-w-0 space-y-3">
          <h3 className="text-sm font-semibold">{t('chart')}</h3>
          <div className="overflow-x-auto border-b pb-1">
            <div className="flex min-w-max items-end">
              {months.map((month) => (
                <div
                  key={month}
                  className="flex min-w-11 flex-1 flex-col items-center gap-2 pt-3 pb-2"
                >
                  <div className="flex h-24 w-1/2 max-w-10 items-end sm:h-36">
                    <Skeleton className={chartHeights[month] + ' w-full sm:h-2/3'} />
                  </div>
                  <Skeleton className="h-3 w-5" />
                  <div className="size-4" />
                </div>
              ))}
            </div>
          </div>
        </section>
        <section className="min-w-0 space-y-3">
          <h3 className="text-sm font-semibold">{t('monthTable')}</h3>
          <div className="max-h-80 overflow-y-auto border-y">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('month')}</TableHead>
                  <TableHead className="text-end">{t('gross')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {months.map((month) => (
                  <TableRow key={month}>
                    <TableCell className="h-11">
                      <Skeleton className="h-4 w-24 max-w-full" />
                    </TableCell>
                    <TableCell>
                      <Skeleton className="ms-auto h-4 w-16" />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </section>
      </div>
    </div>
  )
}
