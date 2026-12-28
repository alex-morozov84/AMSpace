import { useState } from 'react'
import { useTranslations } from 'next-intl'
import type { CoinView } from '@amcore/shared'
import { ArrowRight, MapPin, Pencil, Plus } from 'lucide-react'

import { Button } from '@/shared/ui/button'
import { Disclosure } from '@/shared/ui/disclosure'

import { type Place, placePath } from './controls'
import { Editor } from './editor'
import { Photos } from './photos'
import { Placement } from './placement'
import { Specifications } from './specifications'
import { Timeline } from './timeline'
import type { ArchiveActions } from './use-archive'

type Props = {
  coin: CoinView
  places: Place[]
  api: ArchiveActions
  append: () => void
  next?: () => void
}
export function Card({ coin, places, api, append, next }: Props) {
  const t = useTranslations('coins')
  const [mode, set] = useState<'edit' | 'note' | 'move' | 'correct'>()
  const close = () => {
    api.clear()
    set(undefined)
  }
  const current = coin.placements.find((p) => !p.original && !p.until)
  const initial = coin.placements.find((p) => p.original && !p.until)
  const place = [placePath(places, current?.placeId ?? null) || t('none'), current?.position]
    .filter(Boolean)
    .join(t('separator'))
  const name = coin.title || coin.denomination
  const number = t('number', { n: coin.number })
  const has = (role: string) => coin.photos.some((f) => f.role === role)
  const about = [
    coin.description,
    coin.edgeType,
    coin.mint,
    coin.condition,
    coin.contributor,
    coin.source,
  ].some(Boolean)
  const originLabel = t(
    coin.original === null ? 'unknownOrigin' : coin.original ? 'original' : 'later'
  )
  return (
    <article>
      <header className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b bg-card py-3 pr-12">
        <div className="min-w-0">
          <p className="text-sm text-muted-foreground">
            {[coin.country, coin.year, name && t('shortNumber', { n: coin.number })]
              .filter(Boolean)
              .join(t('separator'))}
          </p>
          <h2 className="line-clamp-2 text-2xl leading-tight font-bold tracking-tight sm:text-3xl">
            {name || number}
          </h2>
        </div>
        <Button
          variant="secondary"
          aria-label={t('edit')}
          className="size-11 sm:w-auto"
          onClick={() => set('edit')}
        >
          <Pencil />
          <span className="hidden sm:inline">{t('edit')}</span>
        </Button>
      </header>
      <div className="pt-4 sm:pt-6">
        <Photos album owner={api.owner} files={coin.photos} />
      </div>

      <Specifications coin={coin} />
      <div className={about ? 'grid gap-x-10 border-t md:grid-cols-2' : 'border-t'}>
        {about && (
          <section className="space-y-3 py-4">
            <h3 className="text-lg font-semibold">{t('aboutCoin')}</h3>
            {coin.description && (
              <p className="text-pretty whitespace-pre-wrap">{coin.description}</p>
            )}
            {[coin.mint, coin.edgeType, coin.condition, coin.contributor, coin.source].some(
              Boolean
            ) && (
              <dl className="space-y-1 text-sm">
                {(['mint', 'edgeType', 'condition', 'contributor', 'source'] as const).map(
                  (k) =>
                    coin[k] && (
                      <div key={k} className="flex flex-wrap gap-x-3">
                        <dt className="text-muted-foreground">{t(k)}</dt>
                        <dd>{coin[k]}</dd>
                      </div>
                    )
                )}
              </dl>
            )}
          </section>
        )}
        <section className={about ? 'min-w-0 divide-y max-md:border-t' : 'min-w-0 divide-y'}>
          <div className="flex items-center justify-between gap-2 py-2">
            <div className="flex items-center gap-2 font-medium">
              <MapPin className="size-4 shrink-0" />
              {place}
            </div>
            <Button variant="ghost" className="h-11 text-primary" onClick={() => set('move')}>
              {t('move')}
            </Button>
          </div>
          <div className="py-2">
            <div className="flex flex-wrap items-center justify-between">
              <h3 className="text-lg font-semibold">{t('note')}</h3>
              <Button variant="ghost" className="h-11 text-primary" onClick={() => set('note')}>
                {t(coin.note ? 'editNote' : 'addNote')}
              </Button>
            </div>
            {coin.note && <p className="pb-2 whitespace-pre-wrap">{coin.note}</p>}
          </div>
        </section>
      </div>
      <div className="flex flex-wrap justify-between border-t py-1">
        <Button variant="ghost" className="h-11 text-primary" onClick={append}>
          <Plus />
          {t(
            has('front') && !has('back')
              ? 'addBack'
              : has('back') && !has('front')
                ? 'addFront'
                : 'append'
          )}
        </Button>
        {next && (
          <Button variant="ghost" className="h-11" onClick={next}>
            <ArrowRight />
            {t('next')}
          </Button>
        )}
      </div>
      <Disclosure animated label={originLabel} className="border-t pt-1 [&>summary]:min-h-11">
        <div className="flex flex-wrap items-center justify-between gap-x-2 text-sm">
          <div>
            {(initial || coin.original) && (
              <p className="text-muted-foreground">
                {[t('initialPlace'), initial?.path.join(' / ') || t('none'), initial?.position]
                  .filter(Boolean)
                  .join(t('separator'))}
              </p>
            )}
          </div>
          <Button variant="ghost" className="h-11 text-primary" onClick={() => set('correct')}>
            {t('correct')}
          </Button>
        </div>
      </Disclosure>
      <Timeline coin={coin} />
      {(mode === 'edit' || mode === 'note') && (
        <Editor coin={coin} api={api} note={mode === 'note'} close={close} />
      )}
      {(mode === 'correct' || mode === 'move') && (
        <Placement
          coin={coin}
          places={places}
          api={api}
          original={mode === 'correct'}
          close={close}
        />
      )}
    </article>
  )
}
