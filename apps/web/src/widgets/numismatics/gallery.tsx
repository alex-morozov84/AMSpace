import { useState } from 'react'
import { useTranslations } from 'next-intl'
import type { CoinArchiveView, CoinGalleryQuery } from '@amcore/shared'
import { ArrowUpDown, GalleryHorizontal, Grid2X2, List, MapPin, Minus, Plus } from 'lucide-react'

import { Button } from '@/shared/ui/button'
import { DebouncedSearchField } from '@/shared/ui/debounced-search-field'
import { Empty, EmptyDescription } from '@/shared/ui/empty'

import { Choice, placePath } from './controls'
import { initial } from './filter-options'
import { Chips, Filters } from './filters'
import { type Mode, TileSkeleton, toolLayout } from './loading'
import { Problem } from './modal'
import { Photo } from './photo-image'
import type { PhotoOrigin } from './photo-transition'
import { Retry } from './retry'
import { Tiles } from './tiles'
import type { ArchiveActions } from './use-archive'
import { useGallery } from './use-gallery'

export type Screen =
  | { type: 'coin'; id: string; fresh?: boolean; photoOrigin?: PhotoOrigin }
  | { type: 'place'; id: string }
  | { type: 'draft'; preferredSide?: 'front' | 'back'; draft: CoinArchiveView['drafts'][number] }
  | { type: 'gallery' | 'places' }
export type Props = {
  data: CoinArchiveView
  api: ArchiveActions
  go: (s: Screen) => void
  start: (kind: 'new' | 'append' | 'place', id?: string) => void
}
function Scale({ size, set }: { size: number; set: (v: number) => void }) {
  const t = useTranslations('coins')
  return (
    <div className="flex items-center gap-1">
      <Button
        size="icon-lg"
        variant="ghost"
        disabled={size === 0}
        aria-label={t('smaller')}
        onClick={() => set(size - 1)}
      >
        <Minus />
      </Button>
      <input
        className="w-[72px] cursor-pointer sm:w-24 accent-primary"
        type="range"
        min={0}
        max={2}
        value={size}
        aria-label={t('scale')}
        onChange={(e) => set(e.target.valueAsNumber)}
      />
      <Button
        size="icon-lg"
        variant="ghost"
        disabled={size === 2}
        aria-label={t('larger')}
        onClick={() => set(size + 1)}
      >
        <Plus />
      </Button>
    </div>
  )
}
const icons = { grid: Grid2X2, catalog: GalleryHorizontal, list: List }
export function Gallery({ data, api, go, start }: Props) {
  const t = useTranslations('coins')
  const [search, find] = useState('')
  const [filters, apply] = useState(initial)
  const [order, sort] = useState<CoinGalleryQuery['order']>('recent')
  const [mode, choose] = useState<Mode>('grid')
  const [size, resize] = useState(1)
  const { query, list, marker, total } = useGallery(api.owner, {
    search,
    order,
    place: 'all',
    view: 'current',
    ...filters,
  })
  return (
    <div className="space-y-3 md:space-y-4">
      <div className="mb-4 flex items-center justify-between gap-2 md:mb-6">
        <h1 className="text-[28px] font-bold tracking-tight md:text-[38px]">{t('collection')}</h1>
        <Button
          className="h-11 px-3 text-base font-semibold md:px-5"
          onClick={() =>
            start(
              'new',
              filters.locations.length === 1
                ? (filters.locations[0].placeId ?? undefined)
                : undefined
            )
          }
        >
          <Plus />
          <span className="sm:hidden">{t('add')}</span>
          <span className="hidden sm:inline">{t('addCoin')}</span>
        </Button>
      </div>
      <div className={toolLayout}>
        <div className="col-span-2 md:col-span-1 [&_input]:h-11 [&_input]:rounded-lg [&_input]:bg-card [&_input]:text-base">
          <DebouncedSearchField
            identity="coin"
            search={search}
            page={1}
            onCommit={find}
            id="coin-search"
            label={t('search')}
            placeholder={t('search')}
            clearLabel={t('reset')}
            maxLength={120}
          />
        </div>
        <Filters owner={api.owner} places={data.places} value={filters} apply={apply} />
        <Choice
          icon={<ArrowUpDown className="hidden size-4 sm:block" />}
          wrapLabel
          label={t('sort')}
          value={order}
          options={[
            ['recent', t('recent')],
            ['oldest', t('oldest')],
          ]}
          change={(v) => sort(v === 'recent' ? v : 'oldest')}
        />
        <div className="col-span-full grid grid-cols-3 justify-self-center rounded-xl bg-muted p-1 lg:col-span-1">
          {(Object.keys(icons) as Mode[]).map((k) => {
            const Icon = icons[k]
            return (
              <Button
                key={k}
                variant={mode === k ? 'selection-soft' : 'ghost'}
                className={
                  mode === k
                    ? 'h-11 bg-card shadow-sm hover:bg-card lg:h-9'
                    : 'h-11 text-muted-foreground lg:h-9'
                }
                size="icon-lg"
                aria-label={t(k)}
                title={t(k)}
                aria-pressed={mode === k}
                onClick={() => choose(k)}
              >
                <Icon className="size-5" />
              </Button>
            )
          })}
        </div>
      </div>
      <Chips places={data.places} value={filters} apply={apply} />
      {data.drafts
        .filter((d) => d.photos.length)
        .map((d) => (
          <Button
            key={d.id}
            className="h-auto min-h-11 max-w-full whitespace-normal"
            variant="outline"
            onClick={() => go({ type: 'draft', draft: d })}
          >
            {d.photos[0]?.state === 'ready' && (
              <span className="w-10 shrink-0">
                <Photo file={d.photos[0]} owner={api.owner} small />
              </span>
            )}
            {t('resume', { n: d.photos.length })}{' '}
            {d.number ? t('number', { n: d.number }) : t(d.kind === 'new' ? 'addCoin' : 'overview')}{' '}
            {placePath(data.places, d.selection ? d.selection.placeId : d.placeId)}
          </Button>
        ))}
      <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
        <span aria-live="polite">
          {!query.isPending && !query.isLoadingError && t('found', { count: total })}
        </span>
        <Button
          variant="ghost"
          className="mr-auto h-9 gap-1 px-1 text-primary"
          onClick={() => go({ type: 'places' })}
        >
          <MapPin />
          {t('places')}
        </Button>
        {mode === 'grid' && <Scale size={size} set={resize} />}
      </div>
      {query.isSuccess && !total && (
        <Empty>
          <EmptyDescription>
            {t(search || filters !== initial ? 'empty' : 'first')}
          </EmptyDescription>
        </Empty>
      )}
      <Tiles
        list={list}
        mode={mode}
        size={size}
        places={data.places}
        owner={api.owner}
        open={(id, photoOrigin) => go({ type: 'coin', id, photoOrigin })}
      />
      <div ref={marker}>
        {query.isFetching && <TileSkeleton mode={mode} size={size} />}
        {query.isPaused && <p role="status">{t('offline')}</p>}
        <Problem error={query.error} />
        {query.isError && <Retry query={query} />}
      </div>
    </div>
  )
}
