'use client'

import { useEffect, useState } from 'react'
import { useTranslations } from 'next-intl'

import { useCurrentUser } from '@/entities/user'
import { financeOfflineRequest, offlineSessionTag } from '@/shared/lib/finance-offline/client'
import { ApiErrorAlert } from '@/shared/ui/api-error-alert'
import { ConfirmDialog } from '@/shared/ui/confirm-dialog'
import { AccountMenu } from '@/widgets/account-menu'

export function PortalAccountMenu() {
  const t = useTranslations('financePreview')
  const { data } = useCurrentUser()
  const [confirm, setConfirm] = useState<{ proceed: () => void; contextSession: string }>()
  const [error, setError] = useState<unknown>()
  const [checking, setChecking] = useState(false)
  const userId = data?.user?.id
  useEffect(() => {
    if (!userId || !('serviceWorker' in navigator)) return
    void financeOfflineRequest('switchOwner', { ownerId: userId }).catch(() => undefined)
  }, [userId])

  async function check(proceed: () => void, discard: boolean, expected?: string) {
    if (checking) return
    const ownerId = data?.user?.id
    const contextSession = data?.contextSession
    if (expected && contextSession !== expected) return
    setChecking(true)
    setError(undefined)
    try {
      const hasWorker =
        'serviceWorker' in navigator && (await navigator.serviceWorker.getRegistration())?.active
      if (!hasWorker || !ownerId || !contextSession) {
        proceed()
        return
      }
      const sessionTag = await offlineSessionTag(contextSession)
      const allowed = await financeOfflineRequest<boolean>('logout', {
        ownerId,
        sessionTag,
        discard,
      })
      if (allowed) {
        setConfirm(undefined)
        proceed()
      } else {
        setConfirm({ proceed, contextSession })
      }
    } catch (failure) {
      setError(failure)
    } finally {
      setChecking(false)
    }
  }

  return (
    <>
      <AccountMenu
        requestLogout={(proceed) => void check(proceed, false)}
        logoutDisabled={checking}
      />
      <ApiErrorAlert error={error} />
      {confirm && (
        <ConfirmDialog
          open
          onOpenChange={(open) => {
            if (!open && !checking) setConfirm(undefined)
          }}
          title={t('offlineLogoutTitle')}
          description={t('offlineLogoutDescription')}
          confirmLabel={t('offlineLogoutConfirm')}
          cancelLabel={t('cancel')}
          variant="destructive"
          onConfirm={() => void check(confirm.proceed, true, confirm.contextSession)}
        />
      )}
    </>
  )
}
