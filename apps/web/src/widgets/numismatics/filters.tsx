import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { coinFiltersSchema } from '@amcore/shared'
import { useQuery } from '@tanstack/react-query'
import { SlidersHorizontal, X } from 'lucide-react'

import { apiClient } from '@/shared/api'
import { type QueryOwner } from '@/shared/api/query-session'
import { Button } from '@/shared/ui/button'
import { Skeleton } from '@/shared/ui/skeleton'

import type { Place } from './controls'
import { type Filter, FilterOptions, initial, keys, locationLabel } from './filter-options'
import { Busy } from './loading'
import { Modal, Problem } from './modal'
import { readIfActive } from './read-if-active'
import { Retry } from './retry'
import { filterKey, headersFor } from './use-archive'

type Props = { value: Filter; places: Place[]; apply: (f: Filter) => void }
function active(f: Filter) {
  return (['view', 'origins', 'locations', ...keys] as const).filter((k) =>
    k === 'view' ? f.view === 'initial' : f[k].length > 0
  )
}
export function Chips({ value, places, apply }: Props) {
  const t = useTranslations('coins')
  const entries = active(value)
  if (!entries.length) return null
  return (
    <div className="flex flex-wrap gap-2">
      {entries.map((k) => {
        const label =
          k === 'view'
            ? t('initialPlace')
            : k === 'locations'
              ? value.locations.map((p) => locationLabel(places, p) || t('none')).join(', ')
              : k === 'origins'
                ? value.origins.map((o) => t(o === 'initial' ? 'original' : o)).join(', ')
                : value[k].join(', ')
        return (
          <Button
            key={k}
            variant="selection-soft"
            className="h-auto min-h-9 max-w-full text-wrap wrap-anywhere"
            onClick={() =>
              apply(
                k === 'view' ? { ...value, view: 'current', locations: [] } : { ...value, [k]: [] }
              )
            }
          >
            {label}
            <X />
          </Button>
        )
      })}
      <Button variant="ghost" onClick={() => apply(initial)}>
        {t('resetFilters')}
      </Button>
    </div>
  )
}
export function Filters({ value, apply, owner, places }: Props & { owner: QueryOwner }) {
  const t = useTranslations('coins')
  const [draft, set] = useState<Filter>()
  const count = active(value).length
  const query = useQuery({
    queryKey: filterKey(owner),
    enabled: !!draft,
    queryFn: async ({ signal }) =>
      coinFiltersSchema.parse(
        await readIfActive(signal, () =>
          apiClient.get('/numismatics/filters', { headers: headersFor(owner), signal })
        )
      ),
    retry: false,
  })
  return (
    <>
      <Button
        variant={count ? 'selection-soft' : 'outline'}
        className="h-11"
        onClick={() => set(value)}
      >
        <SlidersHorizontal />
        {t('filters')}
        {!!count && count}
      </Button>
      {draft && (
        <Modal heading={t('filters')} close={() => set(undefined)}>
          <div className="grid grid-cols-2 gap-3 text-sm font-medium">
            {query.isPaused ? (
              <p role="status" className="col-span-full">
                {t('offline')}
              </p>
            ) : query.isPending ? (
              <Busy className="col-span-full">
                <div className="grid grid-cols-2 gap-3">
                  {[0, 1, 2, 3, 4, 5].map((i) => (
                    <div
                      key={i}
                      className={i === 0 || i === 5 ? 'col-span-full grid gap-1' : 'grid gap-1'}
                    >
                      <Skeleton className="h-5 w-20" />
                      <Skeleton className="h-11" />
                    </div>
                  ))}
                </div>
              </Busy>
            ) : query.error ? (
              <div className="col-span-full">
                <Problem error={query.error} />
                <Retry query={query} />
              </div>
            ) : (
              <FilterOptions places={places} options={query.data} value={draft} change={set} />
            )}
          </div>
          <div className="mt-5 flex justify-between">
            <Button variant="ghost" onClick={() => set(initial)}>
              {t('resetFilters')}
            </Button>
            <Button
              onClick={() => {
                apply(draft)
                set(undefined)
              }}
            >
              {t('apply')}
            </Button>
          </div>
        </Modal>
      )}
    </>
  )
}
