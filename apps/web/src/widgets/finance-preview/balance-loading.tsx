import { Card } from '@/shared/ui/card'
import { Skeleton } from '@/shared/ui/skeleton'

export function BalanceSkeleton({ back = false }: { back?: boolean } = {}) {
  return (
    <div aria-hidden="true" className="space-y-4">
      {back && <Skeleton className="h-11 w-28" />}
      <Card className="p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Skeleton className="h-7 w-32" />
          <div className="grid w-full gap-2 sm:flex sm:w-auto">
            {!back && <Skeleton className="h-11 sm:h-8 sm:w-24" />}
            <Skeleton className="h-11 sm:h-8 sm:w-32" />
          </div>
        </div>
        <div className="grid gap-1.5 sm:grid-cols-2">
          <Skeleton className="h-8" />
          <Skeleton className="h-8" />
        </div>
      </Card>
      <Card className="p-4 sm:p-6">
        <Skeleton className="h-7 w-24" />
        <Skeleton className="h-5 w-2/3" />
        <Skeleton className="h-12" />
      </Card>
      <Card className="p-4 sm:p-6">
        <Skeleton className="h-7 w-24" />
        <div className="grid grid-cols-2 gap-2">
          <Skeleton className="h-8" />
          <Skeleton className="h-8" />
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
      <Skeleton className="h-4 w-56" />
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
