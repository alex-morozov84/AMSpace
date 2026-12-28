import { useEffect, useState } from 'react'
import { useTranslations } from 'next-intl'
import type { CoinPage } from '@amcore/shared'
import { ArrowLeftRight, ChevronRight, MapPin } from 'lucide-react'

import type { QueryOwner } from '@/shared/api/query-session'
import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/button'

import { type Place, placePath } from './controls'
import { type Mode, tileLayout } from './loading'
import { Cover } from './photo-image'
import { type PhotoOrigin, readPhotoOrigin } from './photo-transition'

import styles from './tiles.module.css'
type Item = CoinPage['data'][number]
type Props = {
  owner: QueryOwner
  places: Place[]
  open: (id: string, from?: PhotoOrigin) => void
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
function Tile({ owner, places, mode, item, open }: Props & { item: Item }) {
  const t = useTranslations('coins')
  const [flip, set] = useState(false)
  const { cover, front, back, location, title, number, country, year, denomination } = item
  const list = mode === 'list'
  const dual = mode === 'catalog'
  const primary = front && back && cover?.role !== 'back' ? front : cover
  const other = front && back ? (primary === front ? back : front) : null
  const [pointerOver, setPointerOver] = useState(false)
  const [preview, setPreview] = useState(false)
  const [requested, setRequested] = useState(false)
  useEffect(() => {
    if (!pointerOver || flip || mode !== 'grid' || !other) return
    const timer = window.setTimeout(() => {
      setRequested(true)
      setPreview(true)
    }, 220)
    return () => window.clearTimeout(timer)
  }, [pointerOver, flip, mode, other])
  const showOther = !!other && (flip || (pointerOver && preview))
  const endPreview = () => {
    setPointerOver(false)
    setPreview(false)
  }
  const place = location ? placePath(places, location.placeId) : t('none')
  return (
    <div
      className={cn(
        'relative min-w-0 motion-safe:transition-[background-color,box-shadow,translate] motion-safe:duration-200 motion-safe:ease-out',
        list
          ? 'hover:bg-muted/60'
          : 'rounded-2xl bg-card ring-1 ring-border/60 hover:bg-muted/60 dark:bg-muted/30 dark:hover:bg-muted/70',
        !list &&
          'pointer-fine:hover:shadow-md dark:pointer-fine:hover:shadow-lg dark:pointer-fine:hover:shadow-black/25 motion-safe:pointer-fine:hover:-translate-y-0.75'
      )}
    >
      <button
        type="button"
        className={cn(
          'flex size-full min-w-0 cursor-pointer rounded-2xl p-2 text-start focus-visible:ring-2 focus-visible:ring-ring md:p-3',
          list ? 'items-center gap-3' : 'flex-col gap-2 md:gap-3'
        )}
        onClick={(event) => {
          const clickedCover =
            dual && event.target instanceof Element
              ? event.target.closest<HTMLElement>('[data-coin-cover]')
              : null
          open(item.id, readPhotoOrigin(clickedCover ?? event.currentTarget, !dual))
        }}
      >
        <span
          onPointerEnter={(event) => {
            if (mode === 'grid' && event.pointerType === 'mouse') setPointerOver(true)
          }}
          onPointerLeave={endPreview}
          className={cn(
            'relative grid w-full overflow-hidden rounded-lg',
            list && 'w-14 shrink-0 md:w-20',
            dual && 'grid-cols-2 gap-2'
          )}
        >
          {!dual && primary && (
            <span className={cn('grid', styles.faces)} data-show-other={showOther}>
              <span data-coin-primary className="col-start-1 row-start-1 grid">
                <Cover key={primary.id} owner={owner} file={primary} />
              </span>
              {!list && requested && other && (
                <span data-coin-alternate className="col-start-1 row-start-1 grid">
                  <Cover key={other.id} owner={owner} file={other} />
                </span>
              )}
            </span>
          )}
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
          <strong className="line-clamp-2 text-base leading-tight font-semibold tracking-tight wrap-anywhere md:text-lg">
            {title || denomination || t('number', { n: number })}
          </strong>
          <span className="text-muted-foreground wrap-anywhere">
            {[title && denomination, country, year].filter(Boolean).join(t('separator'))}
          </span>
          <span className="flex min-w-0 items-center gap-1 text-xs text-muted-foreground md:text-[13px]">
            <MapPin className="size-3.5 shrink-0" />
            <span className="truncate">
              {place} {location?.position}
            </span>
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
          variant="secondary"
          className="absolute top-2 right-2 rounded-full border-border bg-card shadow-sm hover:border-foreground/30 hover:bg-muted hover:text-foreground hover:shadow-md motion-safe:pointer-fine:hover:scale-105 motion-safe:active:scale-95 motion-reduce:transition-none md:top-3 md:right-3"
          aria-label={t('flip', { n: number })}
          aria-pressed={flip}
          onClick={() => {
            endPreview()
            setRequested(true)
            set(!flip)
          }}
        >
          <ArrowLeftRight
            className={cn(
              'motion-safe:transition-transform motion-safe:duration-200',
              flip && 'rotate-180'
            )}
          />
        </Button>
      )}
    </div>
  )
}
