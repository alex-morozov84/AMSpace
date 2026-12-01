'use client'

import { useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import { useQueryClient } from '@tanstack/react-query'

import { useCurrentUser } from '@/entities/user'
import { captureQuerySession, isCurrentQuerySession } from '@/shared/api/query-session'
import { financeOfflineRequest, offlineSessionTag } from '@/shared/lib/finance-offline/client'
import { ApiErrorAlert } from '@/shared/ui/api-error-alert'
import { ConfirmDialog } from '@/shared/ui/confirm-dialog'

export type RequestFinanceLogout = (
  proceed: () => void | Promise<void>,
  expected?: string
) => Promise<void>

type Confirmation = {
  proceed: () => void | Promise<void>
  contextSession: string
}

export function useFinanceLogoutGuard() {
  const t = useTranslations('financePreview')
  useCurrentUser()
  const client = useQueryClient()
  const [confirm, setConfirm] = useState<Confirmation>()
  const [error, setError] = useState<unknown>()
  const [checking, setChecking] = useState(false)
  const busy = useRef(false)

  async function check(proceed: Confirmation['proceed'], discard: boolean, expected?: string) {
    if (busy.current) return
    const captured = captureQuerySession(client)
    const owner = captured.owner
    busy.current = true
    setChecking(true)
    setError(undefined)
    try {
      if (expected && owner?.contextSession !== expected)
        throw new Error('finance-logout-session-changed')
      const hasWorker =
        'serviceWorker' in navigator && (await navigator.serviceWorker.getRegistration())?.active
      if (hasWorker) {
        if (!owner) throw new Error('finance-logout-session-changed')
        const sessionTag = await offlineSessionTag(owner.contextSession)
        if (!isCurrentQuerySession(client, captured))
          throw new Error('finance-logout-session-changed')
        const allowed = await financeOfflineRequest<boolean>('logout', {
          ownerId: owner.userId,
          sessionTag,
          discard,
        })
        if (!isCurrentQuerySession(client, captured))
          throw new Error('finance-logout-session-changed')
        if (!allowed) {
          setConfirm({ proceed, contextSession: owner.contextSession })
          return
        }
      }
      setConfirm(undefined)
      await proceed()
    } catch (failure) {
      setError(failure)
    } finally {
      busy.current = false
      setChecking(false)
    }
  }

  const request: RequestFinanceLogout = (proceed, expected) =>
    confirm ? Promise.resolve() : check(proceed, false, expected)
  const feedback = (
    <>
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
  return { request, blocked: checking || !!confirm, feedback }
}
