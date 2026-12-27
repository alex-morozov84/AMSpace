import { useState } from 'react'
import { useFormatter, useTranslations } from 'next-intl'
import type { CoinView } from '@amcore/shared'
import {
  Archive,
  ArrowRight,
  ChevronLeft,
  History,
  MapPin,
  MoveRight,
  NotebookPen,
  Pencil,
  Plus,
  Undo2,
} from 'lucide-react'

import { Button } from '@/shared/ui/button'

import { type Place, placePath } from './controls'
import { Editor } from './editor'
import { Photos } from './photos'
import { Placement } from './placement'
import type { ArchiveActions } from './use-archive'

type Props = {
  coin: CoinView
  places: Place[]
  api: ArchiveActions
  append: () => void
  next?: () => void
  back: () => void
  fromPlace: boolean
}
const head =
  'flex items-center gap-2 text-xl font-bold tracking-tight [&_svg]:size-5 [&_svg]:text-primary'
function Row({ name, value }: { name: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b py-3">
      <dt className="text-muted-foreground">{name}</dt>
      <dd className="max-w-3/5 text-end font-semibold">{value}</dd>
    </div>
  )
}
function Timeline({ coin }: { coin: CoinView }) {
  const t = useTranslations('coins'),
    fmt = useFormatter()
  const membership = (v: boolean | null) => t(v === null ? 'unknown' : v ? 'original' : 'later')
  const path = (p: { path: string[]; position: string }) =>
    [p.path.join(' / ') || t('none'), p.position].filter(Boolean).join(t('separator'))
  const events = coin.placements
    .filter((p) => !p.original)
    .map((p) => ({ at: p.since, title: t('place'), text: path(p), until: p.until, reason: '' }))
  for (const c of coin.corrections) {
    const before = membership(c.before.original),
      after = membership(c.after.original)
    const text = [
      before !== after && before + t('arrow') + after,
      path(c.before) !== path(c.after) && path(c.before) + t('arrow') + path(c.after),
    ]
      .filter(Boolean)
      .join(t('separator'))
    events.push({ at: c.at, title: t('ownerCorrection'), text, reason: c.reason, until: null })
  }
  const date = (v: string) => fmt.dateTime(new Date(v), { dateStyle: 'short', timeStyle: 'short' })
  return (
    <section className="border-t pt-5">
      <h3 className={head}>
        <History />
        {t('history')}
      </h3>
      <ol>
        {events
          .sort((a, b) => b.at.localeCompare(a.at))
          .map((e, i) => (
            <li className="my-4 grid gap-1 text-sm sm:grid-cols-[9rem_1fr]" key={e.at + i}>
              <span className="text-muted-foreground">
                {date(e.at)} {e.until && t('arrow') + date(e.until)}
              </span>
              <div>
                <strong>{e.title}</strong>
                <p>{e.text}</p>
                {e.reason && (
                  <p>
                    {t('reason')} · {e.reason}
                  </p>
                )}
              </div>
            </li>
          ))}
        <li className="my-4 grid text-sm sm:grid-cols-[9rem_1fr]">
          <span className="text-muted-foreground">{date(coin.createdAt)}</span>
          <strong>{t('created')}</strong>
        </li>
      </ol>
    </section>
  )
}

export function Card({ coin, places, api, append, next, back, fromPlace }: Props) {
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
  const name = [coin.denomination, coin.title].filter(Boolean).join(t('separator'))
  const number = t('number', { n: coin.number })
  const has = (role: string) => coin.photos.some((f) => f.role === role)
  return (
    <article>
      <div className="relative mb-5 pr-8 sm:mb-7">
        <div className="flex items-center gap-2 pr-24 text-sm text-muted-foreground">
          <MapPin className="size-4 shrink-0" />
          <span>
            {place}
            {name && t('separator') + number}
          </span>
        </div>
        <h2 className="my-2 text-[25px] leading-tight font-bold tracking-tight sm:pr-36 lg:text-[40px]">
          {name || number}
        </h2>
        <p className="text-sm text-muted-foreground md:text-base">
          {[coin.country, coin.year].filter(Boolean).join(' / ')}
        </p>
        <Button
          variant="outline"
          className="absolute -top-2 right-6 h-11 max-sm:border-none max-sm:bg-transparent max-sm:text-primary sm:top-6"
          onClick={() => set('edit')}
        >
          <Pencil />
          {t('edit')}
        </Button>
      </div>
      <div className="grid items-start gap-5 md:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)] md:gap-x-9 md:gap-y-7">
        <div className="min-w-0">
          <Photos owner={api.owner} files={coin.photos} />
          <div className="mt-2 flex flex-wrap justify-between">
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
        </div>
        <section className="min-w-0 rounded-2xl border bg-card p-4 md:col-start-2 md:row-span-2 md:row-start-1 lg:p-6">
          <h3 className={head}>
            <Archive />
            {t('facts')}
          </h3>
          <dl className="mt-2">
            <Row name={t('current')} value={place} />
            <Row
              name={t('membership')}
              value={t(coin.original === null ? 'unknown' : coin.original ? 'original' : 'later')}
            />
            {(initial || coin.original) && (
              <Row
                name={t('initialPlace')}
                value={[initial?.path.join(' / ') || t('none'), initial?.position]
                  .filter(Boolean)
                  .join(t('separator'))}
              />
            )}
            {(['condition', 'contributor', 'source'] as const).map(
              (k) => coin[k] && <Row key={k} name={t(k)} value={coin[k]} />
            )}
          </dl>
          <div className="my-2 grid justify-items-start text-primary">
            <Button variant="ghost" className="h-11" onClick={() => set('move')}>
              <MoveRight />
              {t('move')}
            </Button>
            <Button
              variant="ghost"
              className="h-auto min-h-11 max-w-full text-start whitespace-normal"
              onClick={() => set('correct')}
            >
              <Undo2 />
              {t('correct')}
            </Button>
          </div>
          <div className="border-t pt-5">
            <h3 className={head}>
              <NotebookPen />
              {t('note')}
            </h3>
            {coin.note && <p className="my-3 whitespace-pre-wrap">{coin.note}</p>}
            <Button variant="ghost" className="h-11 text-primary" onClick={() => set('note')}>
              {t(coin.note ? 'editNote' : 'addNote')}
            </Button>
          </div>
        </section>
        <Timeline coin={coin} />
      </div>
      <Button variant="ghost" onClick={back}>
        <ChevronLeft />
        {t(fromPlace ? 'toPlace' : 'collection')}
      </Button>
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
