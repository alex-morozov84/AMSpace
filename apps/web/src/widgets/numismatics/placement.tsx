import { useState } from 'react'
import { Controller, useWatch } from 'react-hook-form'
import { useTranslations } from 'next-intl'
import type { CoinView } from '@amcore/shared'
import { z } from 'zod'

import { useLocalizedForm } from '@/shared/hooks/use-localized-form'
import { Button } from '@/shared/ui/button'
import { Input } from '@/shared/ui/input'

import { Membership, type Place, PlaceChoice, placePath } from './controls'
import { actions } from './fields'
import { Confirmation, Leave, Modal, Problem } from './modal'
import type { ArchiveActions } from './use-archive'

type Props = {
  coin: CoinView
  places: Place[]
  api: ArchiveActions
  original: boolean
  close: () => void
}
const schema = z.object({
  placeId: z.uuid().nullable(),
  position: z.string().trim().max(120),
  original: z.boolean().nullable(),
  reason: z.string().trim().max(120),
})
export function Placement({ coin, places, api, original, close }: Props) {
  const t = useTranslations('coins')
  const [item] = useState(coin)
  const before = item.placements.find((p) => p.original === original && !p.until)
  const [prompt, ask] = useState<'leave' | 'save'>()
  const form = useLocalizedForm<z.infer<typeof schema>>(
    original ? schema.extend({ reason: z.string().trim().min(1).max(120) }) : schema,
    {
      defaultValues: {
        placeId: before?.placeId ?? null,
        position: before?.position ?? '',
        original: item.original,
        reason: '',
      },
    }
  )
  const {
    control,
    register,
    handleSubmit,
    formState: { isDirty, errors },
  } = form
  const [id, position, membership] = useWatch({
    control,
    name: ['placeId', 'position', 'original'],
  })
  const exit = () => {
    if (!api.busy) {
      if (isDirty) ask('leave')
      else close()
    }
  }
  const recorded = original && before?.placeId === id ? before?.path.join(' / ') : undefined
  const destination = recorded || placePath(places, id) || t('none')
  const old =
    (original ? before?.path.join(' / ') : placePath(places, before?.placeId ?? null)) || t('none')
  const changed =
    (before?.placeId ?? null) !== id ||
    (before?.position ?? '') !== position.trim() ||
    item.original !== membership
  async function commit(data: z.infer<typeof schema>) {
    const target = {
      id: item.id,
      version: item.version,
      placeId: data.placeId,
      position: data.placeId ? data.position : '',
    }
    if (
      await api.change(
        original
          ? { ...target, action: 'correct', original: data.original, reason: data.reason }
          : { ...target, action: 'move' }
      )
    )
      close()
  }
  return (
    <Modal heading={t(original ? 'correct' : 'move')} close={exit}>
      <p className="mb-4 text-sm text-muted-foreground">
        {t(original ? 'initialPlace' : 'current')} · {old} {before?.position}
      </p>
      <form
        className="grid gap-3"
        onSubmit={handleSubmit((data) => (original ? ask('save') : commit(data)))}
      >
        {original && (
          <div>
            {t('membership')}
            <Controller
              control={control}
              name="original"
              render={({ field }) => <Membership value={field.value} change={field.onChange} />}
            />
          </div>
        )}
        <div>
          {t('place')}
          <Controller
            control={control}
            name="placeId"
            render={({ field }) => (
              <PlaceChoice
                places={places}
                value={field.value}
                change={field.onChange}
                recorded={original ? before : undefined}
              />
            )}
          />
        </div>
        {id && (
          <label>
            {t('position')}
            <Input maxLength={120} {...register('position')} />
          </label>
        )}
        {original && (
          <label>
            {t('reason')}
            <Input required maxLength={120} {...register('reason')} />
            {errors.reason && <span role="alert">{errors.reason.message}</span>}
          </label>
        )}
        <Problem error={api.error} />
        <div className={actions}>
          <Button type="button" variant="ghost" onClick={exit}>
            {t('cancel')}
          </Button>
          <Button type="submit" disabled={!changed || api.busy}>
            {t(original ? 'check' : 'move')}
          </Button>
        </div>
      </form>
      <Confirmation
        open={prompt === 'save'}
        onOpenChange={() => ask(undefined)}
        title={t('confirmCorrection')}
        description={t('correctionHint', {
          origin: t(membership === null ? 'unknown' : membership ? 'original' : 'later'),
          place: destination,
          position: id ? position : '',
          reason: form.getValues('reason'),
        })}
        confirmLabel={t('confirm')}
        cancelLabel={t('cancel')}
        onConfirm={() => void handleSubmit(commit)()}
      />
      <Leave open={prompt === 'leave'} hide={() => ask(undefined)} leave={close} />
    </Modal>
  )
}
