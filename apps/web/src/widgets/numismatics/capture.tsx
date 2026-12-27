import { useState } from 'react'
import { useTranslations } from 'next-intl'
import {
  type CoinArchiveView,
  type CoinFields,
  coinFieldsSchema,
  type CoinImage,
} from '@amcore/shared'
import { Camera, Images } from 'lucide-react'

import { useLocalizedForm } from '@/shared/hooks/use-localized-form'
import { Button } from '@/shared/ui/button'
import { Disclosure } from '@/shared/ui/disclosure'
import { Input } from '@/shared/ui/input'

import { Choice, Membership, type Place, PlaceChoice } from './controls'
import { actions, blank, Fields } from './fields'
import { Confirmation, Leave, Modal, Problem } from './modal'
import { Photo, Photos } from './photos'
import type { ArchiveActions } from './use-archive'
import { useCapture } from './use-capture'

type Role = NonNullable<CoinImage['role']>
export function Capture({
  draft,
  api,
  done,
  back,
  places,
  used,
}: {
  draft: CoinArchiveView['drafts'][number]
  api: ArchiveActions
  done: () => void
  back: () => void
  places: Place[]
  used: CoinImage[]
}) {
  const t = useTranslations('coins')
  const [confirm, ask] = useState<{ snapshot: string; run: () => Promise<boolean> }>()
  const snapshot = JSON.stringify([
    draft.selection?.revision,
    draft.photos.map((f) => [f.id, f.state]),
  ])
  const stale = confirm !== undefined && confirm.snapshot !== snapshot
  const [leave, warn] = useState(false)
  const [placeId, choose] = useState(draft.selection ? draft.selection.placeId : draft.placeId)
  const form = useLocalizedForm<CoinFields>(coinFieldsSchema, {
    defaultValues: draft.selection?.details ?? blank,
  })
  const { isDirty } = form.formState
  const {
    field,
    original,
    setOriginal,
    position,
    setPosition,
    roles,
    setRoles,
    sending,
    failures,
    pick,
    pending,
    camera,
    gallery,
    ready,
    files,
    finish,
    discard,
    pause,
  } = useCapture(draft, api, used)
  const exit = () => {
    if (!sending && !api.busy) {
      if (
        isDirty ||
        position !== (draft.selection?.position ?? '') ||
        original !== (draft.selection?.original ?? null) ||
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
          if (await finish(placeId, details)) done()
        })}
      >
        {draft.number && <strong>{t('number', { n: draft.number })}</strong>}{' '}
        <p className="text-sm">{t(draft.kind === 'new' ? 'captureHint' : 'moreHint')}</p>
        <p className="text-sm text-muted-foreground">{t('formats')}</p>
        <div className="flex flex-wrap gap-2">
          <input {...field} ref={camera} capture="environment" />
          <input {...field} ref={gallery} multiple />
          <Button
            type="button"
            className="h-12 flex-1"
            disabled={sending}
            onClick={() => {
              pick(camera)
            }}
          >
            <Camera />
            {t('camera')}
          </Button>
          <Button
            type="button"
            className="h-12 flex-1"
            variant="outline"
            disabled={sending}
            onClick={() => {
              pick(gallery)
            }}
          >
            <Images />
            {t('gallery')}
          </Button>
        </div>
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
            <p>{t('membership')}</p>
            <Membership value={original} change={setOriginal} />

            <p>{t('place')}</p>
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
            {original && placeId && (
              <p className="text-sm text-muted-foreground">{t('bothLocations')}</p>
            )}
            <Disclosure label={t('details')}>
              <Fields form={form} />
            </Disclosure>
          </>
        )}
        {files.length > 12 && <p role="alert">{t('limit')}</p>}
        <Problem error={api.error} />
        <div className={actions}>
          <Button type="button" variant="ghost" disabled={sending || api.busy} onClick={exit}>
            {t('cancel')}
          </Button>
          {ready.length > 0 && (
            <Button
              variant="outline"
              type="button"
              disabled={sending || api.busy}
              onClick={form.handleSubmit(async (details) => {
                if (await pause(placeId, details)) back()
              })}
            >
              {t('pause')}
            </Button>
          )}
          <Button
            type="submit"
            disabled={sending || !files.length || files.length > 12 || api.busy}
          >
            {t('savePhotos', { count: files.length })}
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
