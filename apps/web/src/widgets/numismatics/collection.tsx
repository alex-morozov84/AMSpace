'use client'
import { useLayoutEffect, useRef, useState } from 'react'
import { useTranslations } from 'next-intl'

import { useCurrentUser } from '@/entities/user'
import { getErrorStatus } from '@/shared/api/errors'
import { type QueryOwner, queryOwner } from '@/shared/api/query-session'
import { ApiErrorAlert } from '@/shared/ui/api-error-alert'
import { Button } from '@/shared/ui/button'
import { Skeleton } from '@/shared/ui/skeleton'

import { Capture } from './capture'
import { Card } from './card'
import { Gallery, Places, type Screen } from './gallery'
import { useArchive } from './use-archive'

function Loading() {
  return (
    <div aria-busy="true" className="grid grid-cols-2 gap-4">
      <Skeleton className="col-span-2 h-32" />
      <Skeleton className="aspect-square" />
      <Skeleton className="aspect-square" />
    </div>
  )
}
export function Collection() {
  const me = useCurrentUser()
  const owner = queryOwner(me.data)
  if (owner) return <Owned owner={owner} key={owner.contextSession} />
  if (me.error) return <ApiErrorAlert error={me.error} />
  return <Loading />
}
function Owned({ owner }: { owner: QueryOwner }) {
  const t = useTranslations('coins')
  const api = useArchive(owner)
  const { data, error, isPending, refetch } = api.query
  const [screen, setScreen] = useState<Screen>({ type: 'gallery' })
  const position = useRef(0)
  const gallery = screen.type === 'gallery'
  function go(next: Screen) {
    if (gallery) position.current = window.scrollY
    api.clear()
    setScreen(next)
  }
  useLayoutEffect(() => {
    window.scrollTo(0, screen.type === 'gallery' ? position.current : 0)
  }, [screen])
  if (isPending) return <Loading />
  if (error && [401, 403, 409].includes(getErrorStatus(error) ?? 0))
    return <p role="alert">{t('denied')}</p>
  if (!data)
    return (
      <>
        <ApiErrorAlert error={error} />
        <Button onClick={() => void refetch()}>{t('retry')}</Button>
      </>
    )
  async function start(kind: 'new' | 'append' | 'place', target?: string) {
    const id = crypto.randomUUID()
    if (
      await api.change({
        action: 'start',
        id,
        kind,
        coinId: kind === 'append' ? (target ?? null) : null,
        placeId: kind === 'append' ? null : (target ?? null),
      })
    )
      go({ type: 'draft', id })
  }
  const props = { api, data, go, start }
  const draft = screen.type === 'draft' ? data.drafts.find((d) => d.id === screen.id) : undefined
  const coin = screen.type === 'coin' ? data.coins.find((c) => c.id === screen.id) : undefined
  const place = screen.type === 'place' ? data.places.find((p) => p.id === screen.id) : undefined
  return (
    <div className="space-y-4">
      {!gallery && (
        <Button variant="ghost" onClick={() => go({ type: 'gallery' })}>
          ← {t('collection')}
        </Button>
      )}
      {!!error && (
        <Button variant="outline" onClick={() => void refetch()}>
          {t('retry')}
        </Button>
      )}
      {!!api.error &&
        (getErrorStatus(api.error) === 409 ? (
          <p role="alert">{t('conflict')}</p>
        ) : (
          <ApiErrorAlert error={api.error} />
        ))}
      {!data.exists ? (
        <div className="mx-auto max-w-md space-y-4">
          <h1 className="text-3xl font-semibold">{t('collection')}</h1>
          <p>{t('intro')}</p>
          <Button disabled={api.busy} onClick={() => void api.change({ action: 'create' })}>
            {t('create')}
          </Button>
        </div>
      ) : (
        <>
          <div hidden={!gallery}>
            <Gallery {...props} />
          </div>
          {(place || screen.type === 'places') && (
            <Places {...props} key={place?.id ?? 'places'} place={place} />
          )}
          {screen.type === 'draft' && !draft && <p role="status">{t('conflict')}</p>}
          {draft && (
            <Capture
              key={draft.id}
              api={api}
              draft={draft}
              done={() =>
                go(
                  draft.kind === 'place'
                    ? { type: 'place', id: draft.placeId! }
                    : { type: 'coin', id: draft.coinId ?? draft.id }
                )
              }
            />
          )}
          {coin && (
            <Card
              key={coin.id}
              coin={coin}
              api={api}
              places={data.places}
              append={() => void start('append', coin.id)}
              next={() =>
                void start(
                  'new',
                  coin.placements.find((p) => !p.original && !p.until)?.placeId ?? undefined
                )
              }
            />
          )}
        </>
      )}
    </div>
  )
}
