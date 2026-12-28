import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { type CoinFields, coinFieldsSchema, type CoinView } from '@amcore/shared'

import { useLocalizedForm } from '@/shared/hooks/use-localized-form'
import { Button } from '@/shared/ui/button'

import { actions, blank, Fields } from './fields'
import { Leave, Modal, Problem } from './modal'
import { Photos } from './photos'
import type { ArchiveActions } from './use-archive'

export function Editor({
  coin,
  api,
  note,
  close,
}: {
  coin: CoinView
  api: ArchiveActions
  note: boolean
  close: () => void
}) {
  const t = useTranslations('coins')
  const [original] = useState(coin)
  const [confirm, ask] = useState(false)
  const form = useLocalizedForm<CoinFields>(coinFieldsSchema, {
    defaultValues: { ...blank, ...coinFieldsSchema.strip().parse(original) },
  })
  const { isDirty } = form.formState
  const exit = () => {
    if (!api.busy) {
      if (isDirty) ask(true)
      else close()
    }
  }
  return (
    <Modal heading={t(note ? 'note' : 'editDetails')} close={exit}>
      {!note && <Photos compact owner={api.owner} files={original.photos} />}
      <form
        className="mt-4"
        onSubmit={form.handleSubmit(async (data) => {
          if (
            await api.change({
              ...data,
              contributor: original.contributor,
              action: 'edit',
              id: original.id,
              version: original.version,
            })
          )
            close()
        })}
      >
        <Fields form={form} note={note} />
        <Problem error={api.error} />
        <div className={actions}>
          <Button variant="ghost" type="button" onClick={exit}>
            {t('cancel')}
          </Button>
          <Button type="submit" disabled={!isDirty || api.busy}>
            {t('save')}
          </Button>
        </div>
      </form>
      <Leave open={confirm} hide={() => ask(false)} leave={close} />
    </Modal>
  )
}
