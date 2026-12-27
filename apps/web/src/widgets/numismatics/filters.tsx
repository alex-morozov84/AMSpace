import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { coinFiltersSchema, type CoinGalleryQuery } from '@amcore/shared'
import { useQuery } from '@tanstack/react-query'
import { SlidersHorizontal, X } from 'lucide-react'

import { apiClient } from '@/shared/api'
import { type QueryOwner } from '@/shared/api/query-session'
import { Button } from '@/shared/ui/button'
import { Skeleton } from '@/shared/ui/skeleton'

import { Choice, type Place, PlaceChoice, placePath } from './controls'
import { Busy } from './loading'
import { Modal, Problem } from './modal'
import { readIfActive } from './read-if-active'
import { Retry } from './retry'
import { filterKey, headersFor } from './use-archive'

type Filter = Omit<CoinGalleryQuery, 'search' | 'order' | 'id' | 'cursor'>
export const initial: Filter = { view: 'current', place: 'all' }
type Props = { value: Filter; places: Place[]; apply: (f: Filter) => void }
const keys = ['country', 'denomination', 'year'] as const
function active(f: Filter) {
  return (['view', 'place', ...keys] as const).filter((k) => f[k] !== initial[k])
}
export function Chips({ value, places, apply }: Props) {
  const t = useTranslations('coins')
  const entries = active(value)
  if (!entries.length) return null
  return (
    <div className="flex flex-wrap gap-2">
      {entries.map((k) => (
        <Button
          variant="selection-soft"
          key={k}
          className="h-auto min-h-9 max-w-full text-wrap wrap-anywhere"
          onClick={() => {
            const next = { ...value, [k]: initial[k] }
            if (k === 'place' || (k === 'view' && value.view === 'initial')) {
              next.place = 'all'
              delete next.initialPath
            }
            apply(next)
          }}
        >
          {k === 'view'
            ? t(value.view)
            : k === 'place'
              ? value.initialPath?.join(' / ') || placePath(places, value.place) || t('none')
              : value[k]}
          <X />
        </Button>
      ))}
      <Button variant="ghost" onClick={() => apply(initial)}>
        {t('reset')}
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
  const paths = query.data?.initial ?? []
  const index = paths.findIndex(
    (p) =>
      p.placeId === draft?.place && JSON.stringify(p.path) === JSON.stringify(draft.initialPath)
  )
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
            <div className="col-span-full grid gap-1">
              {t('view')}
              <Choice
                label={t('view')}
                value={draft.view}
                options={(['current', 'initial', 'later', 'unknown'] as const).map((k) => [
                  k,
                  k === 'current' ? t('allCoins') : t(k),
                ])}
                change={(view) =>
                  set({
                    ...draft,
                    view: view as Filter['view'],
                    place: 'all',
                    initialPath: undefined,
                  })
                }
              />
            </div>
            {query.isPaused ? (
              <p role="status" className="col-span-full">
                {t('offline')}
              </p>
            ) : query.isPending ? (
              <Busy className="col-span-full">
                <div className="grid grid-cols-2 gap-3">
                  {[0, 1, 2, 3].map((i) => (
                    <div key={i} className="grid gap-1">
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
              <>
                <div className="grid min-w-0 gap-1">
                  {t('place')}
                  {draft.view === 'initial' ? (
                    <Choice
                      label={t('place')}
                      value={
                        draft.place === 'all'
                          ? 'all'
                          : draft.place === null
                            ? 'none'
                            : String(index)
                      }
                      options={[
                        ['all', t('all')],
                        ['none', t('none')],
                        ...paths.map((p, i): [string, string] => [String(i), p.path.join(' / ')]),
                      ]}
                      change={(v) => {
                        const p = paths[Number(v)]
                        set({
                          ...draft,
                          place: p?.placeId ?? (v === 'none' ? null : 'all'),
                          initialPath: p?.path,
                        })
                      }}
                    />
                  ) : (
                    <PlaceChoice
                      all
                      places={places}
                      value={draft.place}
                      change={(place) => set({ ...draft, place })}
                    />
                  )}
                </div>
                {keys.map((k) => (
                  <div key={k} className="grid min-w-0 gap-1">
                    {t(k)}
                    <Choice
                      label={t(k)}
                      value={draft[k] ?? ''}
                      options={[
                        ['', t('any')],
                        ...(query.data?.[k] ?? [])
                          .slice()
                          .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
                          .map((v): [string, string] => [v, v]),
                      ]}
                      change={(v) => set({ ...draft, [k]: v || undefined })}
                    />
                  </div>
                ))}
              </>
            )}
          </div>
          <p className="my-4 text-sm text-muted-foreground">
            {t(draft.view === 'initial' ? 'initialHint' : 'currentHint')}
          </p>
          <div className="flex justify-between">
            <Button variant="ghost" onClick={() => set(initial)}>
              {t('reset')}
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
