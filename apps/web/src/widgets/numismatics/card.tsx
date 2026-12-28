import { useState } from 'react'
import { useTranslations } from 'next-intl'
import type { CoinArchiveView, CoinView } from '@amcore/shared'
import { ArrowRight, Pencil } from 'lucide-react'

import { Button } from '@/shared/ui/button'

import { Capture, type SidesQuery } from './capture'
import { type Place, placePath } from './controls'
import { Editor } from './editor'
import type { PhotoOrigin } from './photo-transition'
import { Photos } from './photos'
import { Placement } from './placement'
import { Specifications, Specimen } from './specifications'
import type { ArchiveActions } from './use-archive'

type Props = {
  coin: CoinView
  photoOrigin?: PhotoOrigin
  places: Place[]
  api: ArchiveActions
  sidesQuery: SidesQuery
  next?: () => void
}
export function Card({ coin, photoOrigin, places, api, sidesQuery, next }: Props) {
  const t = useTranslations('coins')
  const [upload, setUpload] = useState<{
    draft: CoinArchiveView['drafts'][number]
    side: 'front' | 'back'
  }>()
  const closeUpload = () => {
    api.clear()
    setUpload(undefined)
  }
  const append = (side: 'front' | 'back') => {
    api.clear()
    setUpload({
      side,
      draft: {
        id: crypto.randomUUID(),
        kind: 'append',
        coinId: coin.id,
        placeId: null,
        photos: [],
      },
    })
  }
  const [mode, set] = useState<'edit' | 'note' | 'move'>()
  const close = () => {
    api.clear()
    set(undefined)
  }
  const current = coin.placements.find((p) => !p.original && !p.until)
  const place = [placePath(places, current?.placeId ?? null) || t('none'), current?.position]
    .filter(Boolean)
    .join(t('separator'))
  const name = [coin.denomination, coin.title === coin.denomination ? '' : coin.title]
    .filter(Boolean)
    .join(t('separator'))
  const identity = [coin.country, coin.year, coin.mintMark].filter(Boolean).join(t('separator'))
  return (
    <article>
      <header className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b bg-card py-3 pr-12">
        <div className="min-w-0">
          <h2 className="text-2xl leading-tight font-bold tracking-tight wrap-anywhere sm:text-3xl">
            {name || t('number', { n: coin.number })}
          </h2>
          {identity && (
            <p className="mt-1 text-sm wrap-anywhere text-muted-foreground">{identity}</p>
          )}
          {coin.series && (
            <p className="mt-2 text-sm font-medium wrap-anywhere text-primary">{coin.series}</p>
          )}
        </div>
        <Button
          variant="secondary"
          aria-label={t('editDetails')}
          className="size-11 shrink-0 sm:w-auto"
          onClick={() => set('edit')}
        >
          <Pencil />
          <span className="hidden sm:inline">{t('edit')}</span>
        </Button>
      </header>
      <div className="py-4 sm:pt-6">
        <Photos
          album
          addSide={append}
          photoOrigin={photoOrigin}
          owner={api.owner}
          files={coin.photos}
        />
      </div>
      {coin.description?.trim() && (
        <section className="space-y-2 border-t py-4">
          <h3 className="font-semibold">{t('aboutCoin')}</h3>
          <p className="text-pretty whitespace-pre-wrap">{coin.description}</p>
        </section>
      )}
      <Specifications coin={coin} />
      <Specimen coin={coin} />
      <div className="divide-y border-t">
        <CoinFact
          label={t('currentLocation')}
          value={place}
          action={t('move')}
          onAction={() => set('move')}
        />
        <CoinFact
          label={t('note')}
          value={coin.note || t('noNote')}
          action={t(coin.note ? 'editNote' : 'addNote')}
          onAction={() => set('note')}
        />
      </div>
      {next && (
        <Button variant="ghost" className="h-11" onClick={next}>
          <ArrowRight />
          {t('next')}
        </Button>
      )}
      {upload && (
        <Capture
          key={upload.draft.id}
          api={api}
          places={places}
          used={coin.photos}
          sidesQuery={sidesQuery}
          preferredSide={upload.side}
          draft={
            api.query.data?.drafts.find((draft) => draft.id === upload.draft.id) ?? upload.draft
          }
          back={closeUpload}
          done={closeUpload}
        />
      )}
      {(mode === 'edit' || mode === 'note') && (
        <Editor coin={coin} api={api} note={mode === 'note'} close={close} />
      )}
      {mode === 'move' && (
        <Placement coin={coin} places={places} api={api} original={false} close={close} />
      )}
    </article>
  )
}

function CoinFact({
  label,
  value,
  action,
  onAction,
}: {
  label: string
  value: string
  action: string
  onAction: () => void
}) {
  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 py-2 sm:grid-cols-[9rem_minmax(0,1fr)_auto]">
      <h3 className="col-start-1 row-start-1 text-sm font-medium text-muted-foreground">{label}</h3>
      <p className="col-start-1 row-start-2 text-sm wrap-anywhere whitespace-pre-wrap sm:col-start-2 sm:row-start-1">
        {value}
      </p>
      <Button
        variant="ghost"
        className="col-start-2 row-span-2 row-start-1 text-primary sm:col-start-3 sm:row-span-1"
        onClick={onAction}
      >
        {action}
      </Button>
    </div>
  )
}
