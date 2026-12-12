import { useTranslations } from 'next-intl'

import { Card } from '@/shared/ui/card'
import { Skeleton } from '@/shared/ui/skeleton'

export const catalogGrid = 'grid gap-5 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] md:items-start'

export function CatalogListSkeleton({ places = false, archived = false }) {
  const t = useTranslations('financePreview.catalogPrototype')
  return (
    <>
      <span className="sr-only" role="status">
        {t('loading')}
      </span>
      <Card aria-busy="true" aria-hidden="true" className="gap-0 overflow-hidden py-0">
        {!places && (
          <div className="flex min-h-12 items-center justify-between border-b bg-muted/40 px-4 py-2 max-md:min-h-[3.75rem]">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-4 w-16" />
          </div>
        )}
        <div className="divide-y">
          {['w-32', 'w-24', 'w-40'].map((width) => (
            <div key={width} className="flex min-h-11 items-center justify-between px-4 py-2">
              <Skeleton className={'h-4 max-w-full ' + width} />
              <Skeleton className="size-4" />
            </div>
          ))}
        </div>
        {!places && !archived && <Skeleton className="mx-4 my-3.5 h-4 w-32" />}
      </Card>
    </>
  )
}

export function CatalogSkeleton() {
  const t = useTranslations('financePreview.catalogPrototype')
  return (
    <div className={catalogGrid + ' max-sm:px-2'}>
      <div className="space-y-3">
        <div aria-hidden="true" className="mb-4 flex gap-1 rounded-lg bg-muted p-1">
          <Skeleton className="h-11 flex-1 bg-background md:h-9" />
          <Skeleton className="h-11 flex-1 md:h-9" />
        </div>
        <Skeleton className="h-11 md:h-9" />
        <div className="flex gap-2">
          <Skeleton className="h-11 w-44 md:h-8" />
          <Skeleton className="h-11 w-32 md:h-8" />
        </div>
        <CatalogListSkeleton />
      </div>
      <Card className="hidden p-5 md:grid">
        <p className="text-sm text-muted-foreground">{t('chooseEntry')}</p>
      </Card>
    </div>
  )
}
