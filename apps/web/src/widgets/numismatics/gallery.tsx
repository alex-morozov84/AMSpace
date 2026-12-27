import { useDeferredValue, useState } from 'react'
import { useTranslations } from 'next-intl'
import type { CoinArchiveView } from '@amcore/shared'
import { Plus } from 'lucide-react'

import { Button } from '@/shared/ui/button'
import { Input } from '@/shared/ui/input'
import { Skeleton } from '@/shared/ui/skeleton'

import { Choice, type Place, PlaceChoice, placePath } from './controls'
import { Cover, Photos } from './photos'
import type { ArchiveActions } from './use-archive'
import { useGallery } from './use-gallery'

export type Screen =
  | { type: 'coin' | 'place'; id: string }
  | { type: 'draft'; draft: CoinArchiveView['drafts'][number] }
  | { type: 'gallery' | 'places' }
type Props = {
  data: CoinArchiveView
  api: ArchiveActions
  go: (s: Screen) => void
  start: (kind: 'new' | 'append' | 'place', id?: string) => void
}
export function Gallery({ data, api, go, start }: Props) {
  const t = useTranslations('coins')
  const [search, find] = useState('')
  const [place, filter] = useState<string | null>('all')
  const [order, sort] = useState('recent')
  const [view, setView] = useState('current')
  const origin = view === 'initial'
  const term = useDeferredValue(search.trim())
  const { query, list, marker, total } = useGallery(api.owner, {
    search: term,
    place,
    order: order === 'recent' ? 'recent' : 'oldest',
    view: origin ? 'initial' : view === 'unknown' ? 'unknown' : 'current',
  })
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{t('collection')}</h1>
        <Button className="h-11" onClick={() => start('new')}>
          <Plus />
          {t('add')}
        </Button>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Input
          type="search"
          maxLength={120}
          className="col-span-2 h-11"
          aria-label={t('search')}
          placeholder={t('search')}
          value={search}
          onChange={(e) => find(e.target.value)}
        />
        <PlaceChoice all places={data.places} value={place} change={filter} />
        <Choice
          label={t('sort')}
          value={order}
          options={[
            ['recent', t('recent')],
            ['oldest', t('oldest')],
          ]}
          change={sort}
        />
        <Choice
          label={t('view')}
          value={view}
          options={[
            ['current', t('current')],
            ['initial', t('initial')],
            ['unknown', t('unknown')],
          ]}
          change={setView}
        />
        <Button className="h-11" variant="outline" onClick={() => go({ type: 'places' })}>
          {t('places')}
        </Button>
      </div>
      {data.drafts
        .filter((d) => d.photos.length > 0)
        .map((d) => (
          <Button key={d.id} variant="outline" onClick={() => go({ type: 'draft', draft: d })}>
            {t('resume', { n: d.photos.length })} {placePath(data.places, d.placeId)}
          </Button>
        ))}
      <p className="text-sm text-muted-foreground">
        {query.isPending || query.isLoadingError
          ? null
          : total
            ? t('found', { count: total })
            : term || place !== 'all' || view !== 'current'
              ? t('empty')
              : t('first')}
      </p>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {list.map((c) => {
          const p = c.location
          return (
            <button
              key={c.id}
              type="button"
              className="flex min-w-0 flex-col gap-2 rounded-xl border bg-card p-2 text-start hover:border-primary"
              onClick={() => go({ type: 'coin', id: c.id })}
            >
              {c.cover && <Cover owner={api.owner} file={c.cover} />}
              <strong className="w-full truncate">{c.title || t('number', { n: c.number })}</strong>
              <span className="w-full truncate text-sm text-muted-foreground">
                {c.title && t('number', { n: c.number })}{' '}
                {p ? (origin ? p.path.join(' / ') : placePath(data.places, p.placeId)) : t('none')}{' '}
                {p?.position}
              </span>
            </button>
          )
        })}
      </div>
      <div ref={marker}>
        {query.isFetching && <Skeleton className="h-20 w-full" />}
        {query.isError && (
          <Button
            onClick={() => (query.isFetchNextPageError ? query.fetchNextPage() : query.refetch())}
          >
            {t('retry')}
          </Button>
        )}
      </div>
    </div>
  )
}
function PlaceCoins({ api, place, go }: Pick<Props, 'api' | 'go'> & { place: Place }) {
  const t = useTranslations('coins')
  const { list, marker, query } = useGallery(api.owner, {
    search: '',
    place: place.id,
    order: 'recent',
    view: 'current',
  })
  return (
    <>
      {list.map((c) => (
        <Button key={c.id} variant="outline" onClick={() => go({ type: 'coin', id: c.id })}>
          {t('number', { n: c.number })} {c.title}
        </Button>
      ))}
      <div ref={marker}>
        {query.isFetching && <Skeleton className="h-12 w-full" />}
        {query.isError && (
          <Button
            onClick={() => (query.isFetchNextPageError ? query.fetchNextPage() : query.refetch())}
          >
            {t('retry')}
          </Button>
        )}
      </div>
    </>
  )
}
export function Places({ api, data, go, start, place }: Props & { place?: Place }) {
  const t = useTranslations('coins')
  const [name, setName] = useState(place?.name ?? '')
  const [kind, setKind] = useState(place?.kind ?? t('tray'))
  const [parentId, setParent] = useState(place?.parentId ?? null)
  return (
    <div className="mx-auto max-w-xl space-y-4">
      <h1 className="text-2xl font-bold">
        {place ? placePath(data.places, place.id) : t('places')}
      </h1>
      {place ? (
        <>
          <Photos owner={api.owner} files={place.photos} />
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => start('place', place.id)}>
              {t('overview')}
            </Button>
            <Button onClick={() => start('new', place.id)}>{t('addHere')}</Button>
          </div>
          <PlaceCoins api={api} go={go} place={place} />
        </>
      ) : (
        data.places.map((p) => (
          <Button
            key={p.id}
            className="w-full justify-start"
            variant="outline"
            onClick={() => go({ type: 'place', id: p.id })}
          >
            {placePath(data.places, p.id)}
          </Button>
        ))
      )}
      <details open={!place}>
        <summary>{t(place ? 'edit' : 'newPlace')}</summary>
        <form
          className="mt-4 grid gap-3"
          onSubmit={async (e) => {
            e.preventDefault()
            const id = place?.id ?? crypto.randomUUID()
            if (await api.change({ action: 'place', id, name, kind, parentId }))
              go({ type: 'place', id })
          }}
        >
          <label>
            {t('name')}
            <Input
              required
              maxLength={120}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <label>
            {t('kind')}
            <Input
              required
              maxLength={120}
              value={kind}
              onChange={(e) => setKind(e.target.value)}
            />
          </label>
          <span>{t('parent')}</span>
          <PlaceChoice
            places={data.places.filter((p) => p.id !== place?.id)}
            value={parentId}
            change={setParent}
          />
          <Button type="submit" disabled={api.busy}>
            {t('save')}
          </Button>
        </form>
      </details>
    </div>
  )
}
