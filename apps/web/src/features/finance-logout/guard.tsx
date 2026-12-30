'use client'

import { useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import { useQueryClient } from '@tanstack/react-query'

import { authApi } from '@/shared/api/auth-api'
import {
  captureQuerySession,
  isCurrentQuerySession,
  queryOwner,
  sameQueryOwner,
} from '@/shared/api/query-session'
import { financeOfflineRequest, offlineSessionTag } from '@/shared/lib/finance-offline/client'
import { Alert, AlertDescription } from '@/shared/ui/alert'
import { ApiErrorAlert } from '@/shared/ui/api-error-alert'
import { ConfirmDialog } from '@/shared/ui/confirm-dialog'

export type RequestFinanceLogout = (
  proceed: () => void | Promise<void>,
  expected: string,
  current: () => boolean
) => Promise<void>

type Confirmation = {
  proceed: () => void | Promise<void>
  current: () => boolean
  contextSession: string
}

export function useFinanceLogoutGuard() {
  const t = useTranslations('financePreview')
  const errors = useTranslations('errors')
  const client = useQueryClient()
  const [confirm, setConfirm] = useState<Confirmation>()
  const [error, setError] = useState<unknown>()
  const [checking, setChecking] = useState(false)
  const busy = useRef(false)

  async function check(
    proceed: Confirmation['proceed'],
    discard: boolean,
    expected: string,
    current: () => boolean
  ) {
    if (busy.current) return
    const captured = captureQuerySession(client)
    const owner = captured.owner
    busy.current = true
    setChecking(true)
    setError(undefined)
    try {
      if (!current() || owner?.contextSession !== expected)
        throw new Error('finance-logout-session-changed')
      const hasWorker =
        'serviceWorker' in navigator && (await navigator.serviceWorker.getRegistration())?.active
      if (hasWorker) {
        if (!owner) throw new Error('finance-logout-session-changed')
        // Cookies may have changed without a focus or storage event in this tab.
        if (discard && !sameQueryOwner(owner, queryOwner(await authApi.getMe())))
          throw new Error('finance-logout-session-changed')
        const sessionTag = await offlineSessionTag(owner.contextSession)
        if (!current() || !isCurrentQuerySession(client, captured))
          throw new Error('finance-logout-session-changed')
        const allowed = await financeOfflineRequest<boolean>(
          'logout',
          {
            ownerId: owner.userId,
            sessionTag,
            discard,
          },
          current
        )
        if (!current() || !isCurrentQuerySession(client, captured))
          throw new Error('finance-logout-session-changed')
        if (!allowed) {
          setConfirm({ proceed, current, contextSession: owner.contextSession })
          return
        }
      }
      setConfirm(undefined)
      if (current()) await proceed()
    } catch (failure) {
      setConfirm(undefined)
      setError(failure)
    } finally {
      busy.current = false
      setChecking(false)
    }
  }

  const request: RequestFinanceLogout = (proceed, expected, current) =>
    confirm ? Promise.resolve() : check(proceed, false, expected, current)
  const feedback = (
    <>
      {error instanceof Error && error.message === 'finance-logout-session-changed' ? (
        <Alert variant="destructive">
          <AlertDescription>{errors('CONTEXT_SESSION_CHANGED')}</AlertDescription>
        </Alert>
      ) : (
        <ApiErrorAlert error={error} />
      )}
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
          onConfirm={() =>
            void check(confirm.proceed, true, confirm.contextSession, confirm.current)
          }
        />
      )}
    </>
  )
  return { request, blocked: checking || !!confirm, feedback }
}
