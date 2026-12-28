import { useFormatter, useTranslations } from 'next-intl'
import { COIN_MAX_BYTES, COIN_MIMES } from '@amcore/shared'
import { Camera, Images } from 'lucide-react'

import { fileSizeLabel } from '@/shared/lib/file-size'
import { Button } from '@/shared/ui/button'
import { Disclosure } from '@/shared/ui/disclosure'
import { FilePicker } from '@/shared/ui/file-picker'

type Props = {
  current: () => boolean
  disabled: boolean
  send: (files: File[], rejected: File[]) => Promise<void>
}

export function Intake({ current, disabled, send }: Props) {
  const t = useTranslations('coins')
  const format = useFormatter()
  const units = useTranslations('common.files.units')
  const size = fileSizeLabel(COIN_MAX_BYTES, (n) => format.number(n), units, true)
  return (
    <>
      <FilePicker
        label={t('gallery')}
        accept={COIN_MIMES}
        maxBytes={COIN_MAX_BYTES}
        maxFiles={120}
        camera="environment"
        disabled={disabled}
        onStart={() => current}
        onBatch={send}
        render={({ choose, takePhoto, disabled: locked, dropProps, error }) => (
          <div {...dropProps} className="flex flex-wrap gap-2">
            {takePhoto && (
              <Button type="button" className="h-12 flex-1" disabled={locked} onClick={takePhoto}>
                <Camera />
                {t('camera')}
              </Button>
            )}
            <Button
              type="button"
              className="h-12 flex-1"
              variant="outline"
              disabled={locked}
              onClick={choose}
            >
              <Images />
              {t('gallery')}
            </Button>
            {error && (
              <p role="alert" className="w-full text-destructive">
                {error}
              </p>
            )}
          </div>
        )}
      />
      <Disclosure label={t('photoRequirements')}>
        <p>{t('formats', { size })}</p>
      </Disclosure>
    </>
  )
}
