import { useState } from 'react'
import { useTranslations } from 'next-intl'
import {
  type CoinArchiveView,
  type CoinFields,
  coinFieldsSchema,
  type CoinImage,
} from '@amcore/shared'

import { useLocalizedForm } from '@/shared/hooks/use-localized-form'
import { ApiErrorAlert } from '@/shared/ui/api-error-alert'
import { Button } from '@/shared/ui/button'
import { Input } from '@/shared/ui/input'

import { Choice, type Place, PlaceChoice } from './controls'
import { actions, blank, Fields } from './fields'
import { Intake } from './intake'
import { Confirmation, Leave, Modal, Problem } from './modal'
import { Photo } from './photo-image'
import { Photos } from './photos'
import { Retry } from './retry'
import type { ArchiveActions, useCoin } from './use-archive'
import { useCapture } from './use-capture'

type Role = NonNullable<CoinImage['role']>
export type SidesQuery = Pick<
  ReturnType<typeof useCoin>,
  'error' | 'errorUpdatedAt' | 'isPaused' | 'isFetching' | 'isSuccess' | 'refetch'
>

export function Capture({
  draft,
  api,
  done,
  back,
  places,
  used,
  sidesQuery,
  preferredSide,
}: {
  draft: CoinArchiveView['drafts'][number]
  api: ArchiveActions
  done: () => void
  back: () => void
  places: Place[]
  used: CoinImage[]
  sidesQuery?: SidesQuery
  preferredSide?: 'front' | 'back'
}) {
  const t = useTranslations('coins')
  const common = useTranslations('common')
  const sidesReady =
    !sidesQuery || (sidesQuery.isSuccess && !sidesQuery.isFetching && !sidesQuery.isPaused)
  const [confirm, ask] = useState<{ snapshot: string; run: () => Promise<boolean> }>()
  const snapshot = JSON.stringify([
    draft.selection?.revision,
    draft.photos.map((f) => [f.id, f.state]),
  ])
  const stale = confirm !== undefined && confirm.snapshot !== snapshot
  const [leave, warn] = useState(false)
  const [placeId, choose] = useState(draft.selection ? draft.selection.placeId : draft.placeId)
  const form = useLocalizedForm<CoinFields>(coinFieldsSchema, {
    defaultValues: { ...blank, ...draft.selection?.details },
  })
  const { isDirty } = form.formState
  const {
    send,
    position,
    setPosition,
    roles,
    setRoles,
    sending,
    failures,
    pending,
    ready,
    files,
    finish,
    discard,
    pause,
  } = useCapture(draft, api, used, preferredSide)
  const exit = () => {
    if (!sending && !api.busy) {
      if (
        isDirty ||
        position !== (draft.selection?.position ?? '') ||
        placeId !== (draft.selection ? draft.selection.placeId : draft.placeId) ||
        Object.entries(roles).some(
          ([id, role]) => draft.selection?.choices.find((c) => c.id === id)?.role !== role
        )
      )
        warn(true)
      else back()
    }
  }
  return (
    <Modal
      heading={t(
        draft.kind === 'place' ? 'overview' : draft.kind === 'append' ? 'append' : 'addCoin'
      )}
      close={exit}
    >
      <form
        className="space-y-4"
        onSubmit={form.handleSubmit(async (details) => {
          if (sidesReady && (await finish(placeId, details))) done()
        })}
      >
        <p className="text-sm">{t(draft.kind === 'new' ? 'captureHint' : 'moreHint')}</p>
        <Intake current={api.current} disabled={sending || api.busy} send={send} />
        {sending && <p role="status">{t('sending')}</p>}
        {failures.length > 0 && (
          <p role="alert" className="break-words text-destructive">
            {t('failed', { names: failures.join(', ') })}
          </p>
        )}
        {draft.photos.some((p) => p.state === 'pending') && <p>{t('pending')}</p>}
        <div className="grid grid-cols-2 gap-3">
          {pending && !ready.some((f) => f.id === pending) && (
            <Photo
              key={pending}
              owner={api.owner}
              file={{ id: pending, role: null, state: 'pending', preview: false, createdAt: '' }}
            />
          )}
          {ready.map((f) => (
            <div key={f.id} className="space-y-2">
              <Photos files={[f]} owner={api.owner} compact draft />
              <Choice
                label={t('role')}
                value={files.find((x) => x.id === f.id)?.role ?? 'skip'}
                options={(['front', 'back', 'edge', 'detail', 'skip'] as const).map((k) => [
                  k,
                  t(k),
                ])}
                change={(v) => setRoles({ ...roles, [f.id]: v as Role | 'skip' })}
              />
            </div>
          ))}
        </div>
        {draft.kind === 'new' && (
          <>
            <Fields form={form} />
            <p>{t('currentLocation')}</p>
            <PlaceChoice
              places={places}
              value={placeId}
              change={(v) => {
                choose(v)
                setPosition('')
              }}
            />
            {placeId && (
              <Input
                placeholder={t('position')}
                aria-label={t('position')}
                value={position}
                maxLength={120}
                onChange={(e) => setPosition(e.target.value)}
              />
            )}
          </>
        )}
        {files.length > 12 && <p role="alert">{t('limit')}</p>}
        {sidesQuery && !sidesReady && (
          <SidesStatus query={sidesQuery} offline={t('offline')} loading={common('loading')} />
        )}
        <Problem error={api.error} />
        <div className={actions}>
          <Button type="button" variant="ghost" disabled={sending || api.busy} onClick={exit}>
            {t('cancel')}
          </Button>
          {ready.length > 0 && (
            <Button
              variant="outline"
              type="button"
              disabled={!sidesReady || sending || api.busy}
              onClick={form.handleSubmit(async (details) => {
                if (sidesReady && (await pause(placeId, details))) back()
              })}
            >
              {t('pause')}
            </Button>
          )}
          <Button
            type="submit"
            disabled={!sidesReady || sending || !files.length || files.length > 12 || api.busy}
          >
            {draft.kind === 'new' ? t('saveCoin') : t('savePhotos', { count: files.length })}
          </Button>
        </div>
      </form>
      {draft.photos.length > 0 && (
        <Button
          variant="ghost"
          className="text-destructive"
          disabled={sending || api.busy}
          onClick={() => ask({ snapshot, run: discard })}
        >
          {t('discard')}
        </Button>
      )}
      {stale && <p role="alert">{t('conflict')}</p>}
      <Confirmation
        open={!!confirm && !stale}
        onOpenChange={() => ask(undefined)}
        title={t('discardTitle')}
        description={t('discardHint', { count: draft.photos.length })}
        variant="destructive"
        confirmLabel={t('discard')}
        cancelLabel={t('cancel')}
        onConfirm={async () => {
          if (confirm && !stale && (await confirm.run())) back()
        }}
      />
      <Leave open={leave} hide={() => warn(false)} leave={back} />
    </Modal>
  )
}

function SidesStatus({
  query,
  offline,
  loading,
}: {
  query: SidesQuery
  offline: string
  loading: string
}) {
  if (query.isPaused) return <p role="status">{offline}</p>
  if (query.isFetching) return <p role="status">{loading}</p>
  if (!query.error) return null
  return (
    <div className="space-y-2">
      <ApiErrorAlert error={query.error} />
      <Retry query={query} />
    </div>
  )
}
