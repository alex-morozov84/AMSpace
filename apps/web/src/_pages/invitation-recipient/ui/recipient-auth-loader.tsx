'use client'

import { lazy, Suspense } from 'react'
import { useTranslations } from 'next-intl'

import type { RecipientAuthProps } from './recipient-auth'
import { RecipientSkeleton } from './recipient-skeleton'

// Verification and unavailable invitations share the page entry but need no sign-in tabs.
const Auth = lazy(() =>
  import('./recipient-auth').then(({ RecipientAuth }) => ({ default: RecipientAuth }))
)

export function RecipientAuth(props: RecipientAuthProps) {
  const t = useTranslations('invitationRecipient')
  return (
    <Suspense fallback={<RecipientSkeleton kind="auth" label={t('loading')} />}>
      <Auth {...props} />
    </Suspense>
  )
}
