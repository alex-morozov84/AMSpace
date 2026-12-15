import { Card } from '@/shared/ui/card'
import { Skeleton } from '@/shared/ui/skeleton'

export function BalanceSkeleton() {
  return (
    <div aria-busy="true" className="space-y-4">
      <Skeleton className="h-11 w-28" />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Skeleton className="h-16 w-64" />
        <Skeleton className="h-11 w-full sm:w-48" />
      </div>
      <Card className="gap-4 p-4 sm:p-6">
        <div className="flex flex-col gap-2 sm:flex-row sm:justify-between">
          <Skeleton className="h-11 w-full sm:h-9 sm:w-56" />
          <Skeleton className="h-11 w-full sm:h-9 sm:w-80" />
        </div>
        <Skeleton className="h-40 sm:h-52" />
        <Skeleton className="h-4 w-2/3" />
        <div className="grid grid-cols-2 gap-3 border-t pt-4 md:grid-cols-3">
          <Skeleton className="h-20 w-full max-w-48" />
          <Skeleton className="h-20 w-full max-w-48 justify-self-end md:col-start-3" />
          <ComparisonSkeleton />
        </div>
      </Card>
    </div>
  )
}

export function AccountsSkeleton() {
  return (
    <div aria-busy="true" className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <Skeleton className="h-11 w-1/3 sm:w-64" />
        <Skeleton className="h-11 w-1/2 sm:w-72" />
      </div>
      <div className="flex flex-wrap justify-between gap-2">
        <Skeleton className="h-14 w-48" />
        <Skeleton className="h-12 w-56" />
      </div>
      {[0, 1].map((group) => (
        <Card key={group} className="gap-0 overflow-hidden rounded-xl py-0">
          <Skeleton className="h-12 w-full rounded-none" />
          {[0, 1].map((item) => (
            <div key={item} className="flex h-16 items-center gap-3 border-t px-3 sm:px-5">
              <Skeleton className="size-9" />
              <Skeleton className="me-auto h-9 w-1/3" />
              <Skeleton className="h-5 w-20" />
            </div>
          ))}
        </Card>
      ))}
    </div>
  )
}

export function ComparisonSkeleton() {
  return (
    <>
      <Skeleton className="col-span-full h-20 md:col-span-1 md:col-start-2 md:row-start-1" />
      <Skeleton className="col-span-full h-16" />
      <Skeleton className="col-span-full h-10" />
    </>
  )
}
