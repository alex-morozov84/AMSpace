'use client'
import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { Moon, Sun } from 'lucide-react'

import { useCurrentUser } from '@/entities/user'
import { getErrorStatus } from '@/shared/api/errors'
import { type QueryOwner, queryOwner } from '@/shared/api/query-session'
import { fixedTheme } from '@/shared/lib/theme-availability'
import { useTheme } from '@/shared/store'
import { ApiErrorAlert } from '@/shared/ui/api-error-alert'
import { Button } from '@/shared/ui/button'
import { Skeleton } from '@/shared/ui/skeleton'
import { toast } from '@/shared/ui/toast'

import { Capture } from './capture'
import { Card } from './card'
import { Gallery, type Screen } from './gallery'
import { Busy, CardSkeleton, Loading } from './loading'
import { Modal, Problem } from './modal'
import { LocalPhotos } from './photo-image'
import { Places } from './places'
import { Retry } from './retry'
import { useArchive, useCoin } from './use-archive'

export function Collection() {
  const me = useCurrentUser()
  const owner = queryOwner(me.data)
  if (owner) return <Owned owner={owner} key={owner.contextSession} />
  if (me.error) return <ApiErrorAlert error={me.error} />
  return <Loading />
}
function Owned({ owner }: { owner: QueryOwner }) {
  const t = useTranslations('coins')
  const archive = useArchive(owner)
  const api = {
    ...archive,
    async change(input: Parameters<typeof archive.change>[0]) {
      const saved = await archive.change(input)
      if (saved)
        toast.add({
          type: 'success',
          title: t(
            input.action === 'pause'
              ? 'paused'
              : input.action === 'discard'
                ? 'discarded'
                : input.action === 'move'
                  ? 'moved'
                  : input.action === 'correct'
                    ? 'corrected'
                    : 'saved'
          ),
        })
      return saved
    },
  }
  const [local] = useState(() => new Map<string, File>())
  const { data, error, isPending } = api.query
  const [screen, setScreen] = useState<Screen>({ type: 'gallery' })

  const [origin, remember] = useState<string>()
  const detail = useCoin(
    owner,
    screen.type === 'coin'
      ? screen.id
      : screen.type === 'draft'
        ? (screen.draft.coinId ?? undefined)
        : undefined
  )
  function go(next: Screen) {
    if (screen.type === 'place') remember(screen.id)
    if (next.type === 'gallery') remember(undefined)
    api.clear()
    setScreen(next)
  }
  const back = () => go(origin ? { type: 'place', id: origin } : { type: 'gallery' })
  if (api.query.isPaused && !data) return <p role="status">{t('offline')}</p>
  if (isPending) return <Loading />
  if (error && [401, 403, 409].includes(getErrorStatus(error) ?? 0))
    return <p role="alert">{t('denied')}</p>
  if (!data)
    return (
      <>
        <ApiErrorAlert error={error} />
        <Retry query={api.query} />
      </>
    )
  function start(
    kind: 'new' | 'append' | 'place',
    target?: string,
    preferredSide?: 'front' | 'back'
  ) {
    go({
      type: 'draft',
      preferredSide,
      draft: {
        id: crypto.randomUUID(),
        photos: [],
        kind,
        coinId: kind === 'append' ? (target ?? null) : null,
        placeId: kind === 'append' ? null : (target ?? null),
      },
    })
  }
  const props = { api, data, go, start }
  const draft =
    screen.type === 'draft'
      ? (data.drafts.find((d) => d.id === screen.draft.id) ??
        (screen.draft.photos.length && !api.busy ? undefined : screen.draft))
      : undefined
  const waitingForSides = draft?.kind === 'append' && !detail.data
  const coin = screen.type === 'coin' ? detail.data : undefined
  const place = screen.type === 'place' ? data.places.find((p) => p.id === screen.id) : undefined
  return (
    <LocalPhotos value={local}>
      <div className="space-y-4">
        {screen.type === 'gallery' && <Problem error={api.error} />}
        {!!error && (
          <>
            <ApiErrorAlert error={error} />
            <Retry query={api.query} />
          </>
        )}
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
            <Gallery {...props} />
            {(place || screen.type === 'places') && (
              <Places {...props} key={place?.id ?? 'places'} place={place} />
            )}
            {screen.type === 'draft' && !draft && (
              <Modal heading={t('conflict')} close={back}>
                <Button onClick={back}>{t(origin ? 'places' : 'collection')}</Button>
              </Modal>
            )}
            {waitingForSides && (
              <Modal heading={t('append')} close={back}>
                {detail.isError ? (
                  <div className="space-y-3">
                    <ApiErrorAlert error={detail.error} />
                    <Retry query={detail} />
                  </div>
                ) : detail.isPaused ? (
                  <p role="status">{t('offline')}</p>
                ) : (
                  <Busy>
                    <Skeleton className="h-28 w-full" />
                  </Busy>
                )}
              </Modal>
            )}
            {draft && !waitingForSides && (
              <Capture
                key={draft.id}
                api={api}
                draft={draft}
                places={data.places}
                preferredSide={screen.type === 'draft' ? screen.preferredSide : undefined}
                used={detail.data?.photos ?? []}
                sidesQuery={draft.kind === 'append' ? detail : undefined}
                back={() => (draft.coinId ? go({ type: 'coin', id: draft.coinId }) : back())}
                done={() =>
                  go(
                    draft.kind === 'place'
                      ? { type: 'place', id: draft.placeId! }
                      : { type: 'coin', id: draft.coinId ?? draft.id, fresh: draft.kind === 'new' }
                  )
                }
              />
            )}
            {screen.type === 'coin' && (
              <Modal wide heading={t('card')} close={back}>
                <Problem error={api.error} />
                {detail.isPaused ? (
                  <p role="status">{t('offline')}</p>
                ) : (
                  detail.isPending && <CardSkeleton />
                )}
                {detail.isError && (
                  <>
                    <ApiErrorAlert error={detail.error} />
                    <Retry query={detail} />
                  </>
                )}
                {coin && (
                  <Card
                    key={coin.id}
                    coin={coin}
                    sidesQuery={detail}
                    photoOrigin={screen.photoOrigin}
                    api={api}
                    places={data.places}
                    next={
                      !screen.fresh
                        ? undefined
                        : () =>
                            void start(
                              'new',
                              coin.placements.find((p) => !p.original && !p.until)?.placeId ??
                                undefined
                            )
                    }
                  />
                )}
              </Modal>
            )}
          </>
        )}
      </div>
    </LocalPhotos>
  )
}

export function CollectionTheme() {
  const { resolvedTheme, setTheme } = useTheme()
  const t = useTranslations('coins')
  if (fixedTheme()) return null
  const dark = resolvedTheme === 'dark'
  return (
    <Button
      className="size-11"
      variant="ghost"
      aria-label={t(dark ? 'light' : 'dark')}
      onClick={() => setTheme(dark ? 'light' : 'dark')}
    >
      {dark ? <Sun /> : <Moon />}
    </Button>
  )
}
