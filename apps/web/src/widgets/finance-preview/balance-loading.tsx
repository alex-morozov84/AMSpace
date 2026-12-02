import { Card } from '@/shared/ui/card'
import { Skeleton } from '@/shared/ui/skeleton'

export function BalanceSkeleton() {
  return (
    <div aria-hidden="true" className="space-y-4">
      <Card className="p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Skeleton className="h-7 w-32" />
          <div className="grid w-full gap-2 sm:flex sm:w-auto">
            <Skeleton className="h-11 sm:h-8 sm:w-24" />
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
        <Skeleton className="h-40" />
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
