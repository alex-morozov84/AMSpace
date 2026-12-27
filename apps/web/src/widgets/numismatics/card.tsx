import { useState } from 'react'
import { useTranslations } from 'next-intl'
import type { CoinView } from '@amcore/shared'

import { Button } from '@/shared/ui/button'
import { Input } from '@/shared/ui/input'

import { Membership, type Place, PlaceChoice, placePath } from './controls'
import { Photos } from './photos'
import type { ArchiveActions } from './use-archive'

type Props = { coin: CoinView; places: Place[]; api: ArchiveActions }
export function Card({
  coin,
  places,
  api,
  append,
  next,
}: Props & { append: () => void; next: () => void }) {
  const t = useTranslations('coins')
  const [editing, setEditing] = useState<CoinView>()
  const current = coin.placements.find((p) => !p.until && !p.original)
  return (
    <article className="mx-auto max-w-2xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          {placePath(places, current?.placeId ?? null) || t('none')} {current?.position} ·{' '}
          {t('number', { n: coin.number })}
        </p>
        {!editing && (
          <Button variant="ghost" onClick={() => setEditing(coin)}>
            {t('edit')}
          </Button>
        )}
      </div>
      <h1 className="text-2xl font-bold">{coin.title || t('number', { n: coin.number })}</h1>
      <Photos owner={api.owner} files={coin.photos} />
      {editing ? (
        <form
          className="grid gap-3"
          onSubmit={async (e) => {
            e.preventDefault()
            const { title, note, condition, contributor, source, id, version } = editing
            if (
              await api.change({
                action: 'edit',
                title,
                note,
                condition,
                contributor,
                source,
                id,
                version,
              })
            )
              setEditing(undefined)
          }}
        >
          {(['title', 'note', 'condition', 'contributor', 'source'] as const).map((k) => (
            <label key={k}>
              {t(k)}
              {k === 'note' ? (
                <textarea
                  className="min-h-32 w-full rounded-md border border-input p-3"
                  maxLength={5000}
                  value={editing.note}
                  onChange={(e) => setEditing({ ...editing, note: e.target.value })}
                />
              ) : (
                <Input
                  maxLength={120}
                  value={editing[k]}
                  onChange={(e) => setEditing({ ...editing, [k]: e.target.value })}
                />
              )}
            </label>
          ))}
          <Button type="submit" disabled={api.busy}>
            {t('save')}
          </Button>
          <Button type="button" variant="outline" onClick={() => setEditing(undefined)}>
            {t('cancel')}
          </Button>
        </form>
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={append}>
              {t('append')}
            </Button>
            <Button onClick={next}>{t('next')}</Button>
          </div>
          <p className="whitespace-pre-wrap break-words">{coin.note}</p>
          {(['condition', 'contributor', 'source'] as const).map(
            (k) =>
              coin[k] && (
                <p key={k}>
                  {t(k)} · {coin[k]}
                </p>
              )
          )}
          <p>{t(coin.original === null ? 'unknown' : coin.original ? 'original' : 'later')}</p>
          <Placement key={'current' + coin.version} coin={coin} api={api} places={places} />
          <Placement
            key={'original' + coin.version}
            coin={coin}
            api={api}
            places={places}
            original
          />
          <details>
            <summary>{t('history')}</summary>
            {coin.placements.map((p) => (
              <p key={p.since + String(p.original)}>
                {t(p.original ? 'initial' : 'current')} · {p.path.join(' / ')} {p.position} ·{' '}
                {new Date(p.since).toLocaleString()}{' '}
                {p.until && <>→ {new Date(p.until).toLocaleString()}</>}
              </p>
            ))}
            {coin.corrections.map((c) => (
              <p key={c.at}>
                {new Date(c.at).toLocaleString()} · {c.reason}
              </p>
            ))}
          </details>
        </>
      )}
    </article>
  )
}
function Placement({ coin, api, places, original = false }: Props & { original?: boolean }) {
  const t = useTranslations('coins')
  const place = coin.placements.find((p) => !p.until && p.original === original)
  const [placeId, change] = useState(place?.placeId ?? null)
  const [position, setPosition] = useState(place?.position ?? '')
  const [membership, set] = useState(coin.original)
  const [reason, explain] = useState('')
  const target = { id: coin.id, version: coin.version, placeId, position }
  return (
    <details className="rounded-xl border bg-card p-4">
      <summary className="cursor-pointer font-medium">
        {t(original ? 'correct' : 'move')} ·{' '}
        {original
          ? place?.path.join(' / ') || t('none')
          : placePath(places, place?.placeId ?? null) || t('none')}
      </summary>
      <div className="mt-4 grid gap-3">
        {original && <Membership value={membership} change={set} />}
        <PlaceChoice places={places} value={placeId} change={change} />
        {placeId && (
          <Input
            aria-label={t('position')}
            placeholder={t('position')}
            value={position}
            onChange={(e) => setPosition(e.target.value)}
            maxLength={120}
          />
        )}
        {original && (
          <Input
            aria-label={t('reason')}
            placeholder={t('reason')}
            value={reason}
            onChange={(e) => explain(e.target.value)}
            maxLength={120}
          />
        )}
        <Button
          disabled={api.busy || (original && !reason.trim())}
          onClick={() =>
            void api.change(
              original
                ? { ...target, action: 'correct', original: membership, reason }
                : { ...target, action: 'move' }
            )
          }
        >
          {t('save')}
        </Button>
      </div>
    </details>
  )
}
