import { useTranslations } from 'next-intl'

import { Card } from '@/shared/ui/card'
import { Skeleton } from '@/shared/ui/skeleton'

export const catalogGrid = 'mx-auto w-full max-w-4xl'

export const catalogLinksList = 'max-h-52 divide-y overflow-y-auto rounded-md border empty:hidden'
export const catalogLinkRow = 'flex min-h-11 items-center gap-1 ps-3 pe-1'

export function CatalogLinksSkeleton({ choosing }: { choosing: boolean }) {
  const t = useTranslations('financePreview.catalogPrototype')
  const widths = choosing ? ['w-32', 'w-24', 'w-40', 'w-28'] : ['w-32', 'w-24']
  return (
    <>
      <span className="sr-only" role="status">
        {t('loading')}
      </span>
      <div aria-busy="true" aria-hidden="true" className={catalogLinksList}>
        {widths.map((width) => (
          <div className={catalogLinkRow} key={width}>
            {choosing && <Skeleton className="me-1 size-4 rounded-sm" />}
            <div className="min-w-0 flex-1">
              <Skeleton className={'h-4 max-w-full ' + width} />
            </div>
            {!choosing &&
              ['favorite', 'remove'].map((action) => (
                <div key={action} className="grid size-8 place-items-center max-md:size-11">
                  <Skeleton className="size-4" />
                </div>
              ))}
          </div>
        ))}
      </div>
    </>
  )
}

export function CatalogListSkeleton({ places = false, income = false }) {
  const t = useTranslations('financePreview.catalogPrototype')
  return (
    <>
      <span className="sr-only" role="status">
        {t('loading')}
      </span>
      <Card aria-busy="true" aria-hidden="true" className="gap-0 overflow-hidden py-0">
        {!places && (
          <div className="flex min-h-12 items-center justify-between border-b bg-muted/40 px-4 py-2">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-4 w-16" />
          </div>
        )}
        <div className="divide-y">
          {['w-32', 'w-24', 'w-40'].map((width) => (
            <div key={width} className="flex min-h-12 items-center justify-between px-4 py-2">
              {income && <Skeleton className="me-4 size-4 rounded-full" />}
              <Skeleton className={'me-auto h-4 max-w-full ' + width} />
              <Skeleton className="size-4" />
            </div>
          ))}
        </div>
      </Card>
    </>
  )
}

export function CatalogSkeleton() {
  return (
    <div className={catalogGrid + ' space-y-3 max-sm:px-2'}>
      <div aria-hidden="true" className="mb-4 flex items-center justify-between gap-2">
        <Skeleton className="h-13 flex-1 md:h-11 sm:max-w-lg" />
        <Skeleton className="size-11 sm:h-9 sm:w-24" />
      </div>
      <div className="flex flex-wrap gap-2">
        <Skeleton className="h-11 flex-1 max-md:basis-full md:h-9" />
        <Skeleton className="h-11 w-40 max-sm:flex-1 md:h-9" />
        <Skeleton className="h-11 w-44 max-sm:flex-1 md:h-9" />
      </div>
      <CatalogListSkeleton />
    </div>
  )
}
