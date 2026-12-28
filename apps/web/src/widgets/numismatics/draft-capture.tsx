import type { ComponentProps } from 'react'
import { useTranslations } from 'next-intl'

import { ApiErrorAlert } from '@/shared/ui/api-error-alert'
import { Skeleton } from '@/shared/ui/skeleton'

import { Capture, type SidesQuery } from './capture'
import { Busy } from './loading'
import { Modal } from './modal'
import { Retry } from './retry'
import type { useCoin } from './use-archive'

type Props = Omit<ComponentProps<typeof Capture>, 'sidesQuery' | 'used'> & {
  detail: SidesQuery & Pick<ReturnType<typeof useCoin>, 'data' | 'isError'>
}

export function DraftCapture({ detail, ...props }: Props) {
  const t = useTranslations('coins')
  const append = props.draft.kind === 'append'
  if (append && !detail.data)
    return (
      <Modal heading={t('append')} close={props.back}>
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
    )

  return (
    <Capture {...props} used={detail.data?.photos ?? []} sidesQuery={append ? detail : undefined} />
  )
}
