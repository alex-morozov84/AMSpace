import { useState } from 'react'
import { useTranslations } from 'next-intl'
import type { CoinPage } from '@amcore/shared'
import { ArrowLeftRight, ChevronRight } from 'lucide-react'

import type { QueryOwner } from '@/shared/api/query-session'
import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/button'

import { type Place, placePath } from './controls'
import { Cover } from './photos'
export type Mode = 'grid' | 'catalog' | 'list'
type Item = CoinPage['data'][number]
type Props = {
  owner: QueryOwner
  places: Place[]
  origin: boolean
  open: (id: string) => void
  mode: Mode
}
const grids = [
  'grid-cols-3 md:grid-cols-5 lg:grid-cols-6',
  'grid-cols-2 md:grid-cols-4 lg:grid-cols-5',
  'grid-cols-1 md:grid-cols-3 lg:grid-cols-4',
]
export function Tiles({ list, size, ...props }: Props & { list: Item[]; size: number }) {
  return (
    <div
      className={cn(
        'grid gap-2.5 md:gap-[18px]',
        props.mode === 'grid'
          ? grids[size]
          : props.mode === 'catalog'
            ? 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3'
            : 'grid-cols-1 gap-0 divide-y rounded-2xl border bg-card md:gap-0'
      )}
    >
      {list.map((item) => (
        <Tile key={item.id} {...props} item={item} />
      ))}
    </div>
  )
}
function Tile({ owner, places, origin, mode, item, open }: Props & { item: Item }) {
  const t = useTranslations('coins')
  const [flip, set] = useState(false)
  const { cover, front, back, location, title, number, country, year, denomination } = item
  const list = mode === 'list'
  const dual = mode === 'catalog'
  const primary = front && back && cover?.role !== 'back' ? front : cover
  const other = front && back ? (primary === front ? back : front) : null
  const visible = flip && other ? other : primary
  const place = location
    ? origin
      ? location.path.join(' / ')
      : placePath(places, location.placeId)
    : t('none')
  return (
    <div
      className={cn('relative min-w-0', !list && 'rounded-2xl border bg-card hover:border-primary')}
    >
      <button
        type="button"
        className={cn(
          'flex size-full min-w-0 cursor-pointer rounded-2xl p-[7px] text-start focus-visible:ring-2 focus-visible:ring-ring md:p-2.5',
          list ? 'items-center gap-3' : 'flex-col gap-2 md:gap-3'
        )}
        onClick={() => open(item.id)}
      >
        <span
          className={cn(
            'grid w-full overflow-hidden rounded-xl bg-muted',
            list && 'w-14 shrink-0 md:w-20',
            dual && 'grid-cols-2 gap-2'
          )}
        >
          {!dual && visible && <Cover key={visible.id} owner={owner} file={visible} />}
          {dual &&
            (['front', 'back'] as const).map((side) => {
              const file = item[side]
              return file ? (
                <Cover owner={owner} key={file.id} file={file} />
              ) : (
                <span
                  key={side}
                  className="m-2 grid aspect-square place-items-center rounded-full border border-dashed border-muted-foreground p-2 text-center text-xs text-muted-foreground"
                >
                  {t(side === 'front' ? 'noFront' : 'noBack')}
                </span>
              )
            })}
        </span>
        <span
          className={cn(
            'grid w-full min-w-0 gap-1 px-1 pb-1 text-[13px] md:text-sm',
            list && 'md:grid-cols-4 md:items-center'
          )}
        >
          <strong className="line-clamp-2 text-base leading-tight tracking-tight wrap-anywhere md:text-lg">
            {denomination || title || t('number', { n: number })}
          </strong>
          {(country || year) && <span>{[country, year].filter(Boolean).join(t('separator'))}</span>}
          {title && denomination && (
            <span className="line-clamp-2 text-muted-foreground wrap-anywhere">{title}</span>
          )}
          <span className="text-muted-foreground wrap-anywhere">
            {(title || denomination) && t('shortNumber', { n: number })}{' '}
            {origin && t('initialPlace')} {place} {location?.position}
          </span>
          {item.original === null && (
            <span className="w-fit rounded-md bg-warning-soft px-2 py-1 text-warning text-xs font-medium wrap-anywhere">
              {t('unknownShort')}
            </span>
          )}
        </span>
        {list && <ChevronRight className="size-4 shrink-0" />}
      </button>
      {other && !dual && !list && (
        <Button
          size="icon-lg"
          variant="outline"
          className="absolute top-2 right-2 rounded-full bg-card! shadow-sm md:top-3 md:right-3"
          aria-label={t('flip', { n: number })}
          aria-pressed={flip}
          onClick={() => set(!flip)}
        >
          <ArrowLeftRight />
        </Button>
      )}
    </div>
  )
}
