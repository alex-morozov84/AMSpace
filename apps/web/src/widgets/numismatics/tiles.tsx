import { useState } from 'react'
import { useTranslations } from 'next-intl'
import type { CoinPage } from '@amcore/shared'
import { ArrowLeftRight, ChevronRight, CircleHelp, MapPin } from 'lucide-react'

import type { QueryOwner } from '@/shared/api/query-session'
import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/button'

import { type Place, placePath } from './controls'
import { type Mode, tileLayout } from './loading'
import { Cover } from './photos'
type Item = CoinPage['data'][number]
type Props = {
  owner: QueryOwner
  places: Place[]
  origin: boolean
  open: (id: string) => void
  mode: Mode
}
export function Tiles({ list, size, ...props }: Props & { list: Item[]; size: number }) {
  return (
    <div className={tileLayout(props.mode, size)}>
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
      className={cn(
        'group relative min-w-0 motion-safe:transition-[background-color,box-shadow,translate] motion-safe:duration-200',
        list
          ? 'hover:bg-muted/60'
          : 'rounded-2xl bg-card ring-1 ring-border/60 hover:shadow-lg hover:ring-primary/40 focus-within:ring-primary/60 motion-safe:hover:-translate-y-1'
      )}
    >
      <button
        type="button"
        className={cn(
          'flex size-full min-w-0 cursor-pointer rounded-2xl p-2 text-start focus-visible:ring-2 focus-visible:ring-ring md:p-3',
          list ? 'items-center gap-3' : 'flex-col gap-2 md:gap-3'
        )}
        onClick={() => open(item.id)}
      >
        <span
          className={cn(
            'grid w-full overflow-hidden rounded-xl bg-muted motion-safe:[&_img]:transition-transform motion-safe:[&_img]:duration-300 motion-safe:group-hover:[&_img]:scale-[1.035]',
            list && 'w-14 shrink-0 md:w-20',
            dual && 'grid-cols-2 gap-2',
            !list && 'p-1.5 md:p-2.5'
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
            'grid w-full min-w-0 gap-1.5 px-1 pb-1.5 text-[13px] md:text-sm',
            list && 'md:grid-cols-3 md:items-center'
          )}
        >
          <strong className="line-clamp-2 text-base leading-tight font-semibold tracking-tight wrap-anywhere group-hover:text-primary md:text-lg">
            {title || denomination || t('number', { n: number })}
          </strong>
          <span className="text-muted-foreground wrap-anywhere">
            {[title && denomination, country, year].filter(Boolean).join(t('separator'))}
          </span>
          <span className="flex min-w-0 items-center gap-1 text-xs text-muted-foreground md:text-[13px]">
            <MapPin className="size-3.5 shrink-0" />
            <span className="truncate">
              {origin && t('initialPlace') + t('separator')}
              {place} {location?.position}
            </span>
            {item.original === null && (
              <span title={t('unknownOrigin')} className="shrink-0">
                <CircleHelp className="size-3.5" aria-hidden />
                <span className="sr-only">{t('unknownOrigin')}</span>
              </span>
            )}
            {(title || denomination) && (
              <span className="ml-auto shrink-0 tabular-nums">
                {t('shortNumber', { n: number })}
              </span>
            )}
          </span>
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
