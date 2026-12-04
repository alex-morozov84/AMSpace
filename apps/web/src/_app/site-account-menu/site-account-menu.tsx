'use client'

import { useEffect } from 'react'

import { useCurrentUser } from '@/entities/user'
import { useFinanceLogoutGuard } from '@/features/finance-logout'
import { financeOfflineRequest } from '@/shared/lib/finance-offline/client'
import { AccountMenu } from '@/widgets/account-menu'

export function SiteAccountMenu() {
  const { data } = useCurrentUser()
  const userId = data?.user?.id
  useEffect(() => {
    if (!userId || !('serviceWorker' in navigator)) return
    void financeOfflineRequest('switchOwner', { ownerId: userId }).catch(() => undefined)
  }, [userId])

  const { request, blocked, feedback } = useFinanceLogoutGuard()
  return (
    <>
      <AccountMenu
        settingsHref="/settings"
        requestLogout={(proceed) => void request(proceed)}
        logoutDisabled={blocked}
      />
      {feedback}
    </>
  )
}
