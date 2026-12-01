'use client'

import dynamic from 'next/dynamic'
import { useTranslations } from 'next-intl'

import { Skeleton } from '@/shared/ui/skeleton'

function SecurityLoading() {
  const t = useTranslations('accountMfa')
  return (
    <div role="status">
      <span className="sr-only">{t('loading')}</span>
      <Skeleton className="h-20 w-full" />
    </div>
  )
}

export const AccountSecurityClient = dynamic(
  () => import('./client').then((m) => m.AccountSecurityClient),
  {
    ssr: false,
    loading: SecurityLoading,
  }
)
