import type { ReactNode } from 'react'
import { useTranslations } from 'next-intl'

import { cn } from '@/shared/lib/utils'
import { Skeleton } from '@/shared/ui/skeleton'
export type Mode = 'grid' | 'list' | 'catalog'
export const toolLayout =
  'grid grid-cols-[1fr_1.36fr] gap-2 md:grid-cols-[1fr_auto_13rem] md:gap-3 lg:grid-cols-[1fr_auto_13rem_auto]'
const grids = [
  'grid-cols-3 md:grid-cols-5 lg:grid-cols-6',
  'grid-cols-2 md:grid-cols-4 lg:grid-cols-5',
  'grid-cols-1 md:grid-cols-3 lg:grid-cols-4',
]
export function tileLayout(mode: Mode, size: number) {
  return cn(
    'grid gap-2.5 md:gap-[18px]',
    mode === 'grid'
      ? grids[size]
      : mode === 'catalog'
        ? 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3'
        : 'grid-cols-1 gap-0 divide-y rounded-2xl border bg-card md:gap-0'
  )
}

export function Busy({ children, className }: { children: ReactNode; className?: string }) {
  const t = useTranslations('common')
  return (
    <div className={className}>
      <span role="status" className="sr-only">
        {t('loading')}
      </span>
      <div aria-busy="true" aria-hidden="true" inert>
        {children}
      </div>
    </div>
  )
}
export function TileSkeleton({ mode, size }: { mode: Mode; size: number }) {
  return (
    <Busy>
      <div className={tileLayout(mode, size)}>
        {Array.from({ length: mode === 'grid' ? 10 : 6 }, (_, i) => (
          <div
            key={i}
            className={cn(
              'flex gap-2 p-2 md:p-2.5',
              mode === 'list' ? 'items-center' : 'flex-col rounded-2xl border bg-card'
            )}
          >
            <Skeleton
              className={
                mode === 'list'
                  ? 'size-14 md:size-20'
                  : mode === 'grid'
                    ? 'aspect-square'
                    : 'aspect-[2]'
              }
            />
            <div className="grid flex-1 gap-2 py-1">
              <Skeleton className="h-5 w-3/4" />
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-4 w-2/3" />
            </div>
          </div>
        ))}
      </div>
    </Busy>
  )
}
export function Loading() {
  return (
    <div className="space-y-3 md:space-y-4">
      <div aria-hidden="true" inert>
        <div className="mb-4 flex justify-between md:mb-6">
          <Skeleton className="h-11 w-36 md:h-14" />
          <Skeleton className="h-11 w-28 md:w-44" />
        </div>
        <div className={toolLayout}>
          <Skeleton className="col-span-2 h-11 md:col-span-1" />
          <Skeleton className="h-11 md:w-32" />
          <Skeleton className="h-11" />
          <Skeleton className="col-span-full h-11 lg:col-span-1 lg:w-80" />
        </div>
        <div className="mt-3 flex justify-between md:mt-4">
          <Skeleton className="h-9 w-36" />
          <Skeleton className="h-9 w-36" />
        </div>
      </div>
      <TileSkeleton mode="grid" size={1} />
    </div>
  )
}
export function CardSkeleton() {
  return (
    <Busy>
      <Skeleton className="h-5 w-40" />
      <Skeleton className="my-3 h-9 w-2/3" />
      <Skeleton className="mb-6 h-5 w-1/3" />
      <div className="grid items-start gap-5 md:grid-cols-[1.65fr_1fr] md:gap-9">
        <div className="grid grid-cols-2 gap-3">
          <Skeleton className="aspect-square" />
          <Skeleton className="aspect-square" />
        </div>
        <div className="space-y-5 rounded-2xl border bg-card p-5">
          <Skeleton className="h-7 w-3/4" />
          {[0, 1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-8" />
          ))}
        </div>
      </div>
    </Busy>
  )
}
