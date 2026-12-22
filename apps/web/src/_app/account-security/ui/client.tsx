'use client'

import { type ReactNode, useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import {
  frontendAuthPath,
  type MfaBrowserResult,
  type MfaBrowserView,
  productAdminReturnPath,
} from '@amcore/shared'
import { useQueryClient } from '@tanstack/react-query'

import { AccountMfaController, AccountMfaJourney } from '@/features/account-mfa'
import { type RequestFinanceLogout, useFinanceLogoutGuard } from '@/features/finance-logout'
import { apiClient } from '@/shared/api/http-client'
import { useRouteProgressRouter } from '@/shared/lib/route-progress/use-route-progress-router'

export interface AccountSecurityPlacement {
  apiBase: '/auth/mfa' | '/product-admin/auth/mfa'
  logoutPath: '/auth/logout' | '/product-admin/auth/logout'
  passwordRecoveryHref: string
  loginHref: string
  completeHref: string
}

interface AccountSecurityProps {
  placement: AccountSecurityPlacement
  settingsPage?: { content: ReactNode; contextSession: string }
}

export function AccountSecurityClient({
  placement,
  settingsPage,
  guardPersonalLogout,
}: AccountSecurityProps & { guardPersonalLogout?: boolean }) {
  const requestedFlow = useSearchParams().get('flow') ?? ''
  const props = { placement, settingsPage, requestedFlow }
  const key = `${placement.apiBase}:${requestedFlow}`
  return guardPersonalLogout ? (
    <PersonalAccountSecurity key={key} {...props} />
  ) : (
    <AccountSecurityInstance key={key} {...props} />
  )
}

function PersonalAccountSecurity(props: AccountSecurityProps & { requestedFlow: string }) {
  const { request, feedback } = useFinanceLogoutGuard()
  return (
    <>
      <AccountSecurityInstance {...props} requestLogout={request} />
      {feedback}
    </>
  )
}

function AccountSecurityInstance({
  placement,
  settingsPage,
  requestedFlow,
  requestLogout,
}: AccountSecurityProps & { requestedFlow: string; requestLogout?: RequestFinanceLogout }) {
  const router = useRouteProgressRouter()
  const queryClient = useQueryClient()
  const [controller] = useState(
    () =>
      new AccountMfaController({
        recoveryScope: `${placement.apiBase}:flow:${requestedFlow}`,
        inspect: (operationId, flowBinding) =>
          apiClient.get<MfaBrowserView>(
            `${placement.apiBase}${operationId ? `?operationId=${encodeURIComponent(operationId)}` : ''}`,
            {
              headers: {
                'x-amcore-mfa-flow': flowBinding ?? requestedFlow,
              },
            }
          ),
        command: (command) => apiClient.post<MfaBrowserResult>(placement.apiBase, command),
        resolveStart: (operationId, purpose) =>
          apiClient.post<MfaBrowserResult>(`${placement.apiBase}/settings-start/status`, {
            action: 'status',
            operationId,
            purpose,
          }),
      })
  )
  useEffect(
    () =>
      controller.subscribe(() => {
        if (controller.getSnapshot().phase === 'changed') queryClient.clear()
      }),
    [controller, queryClient]
  )
  return (
    <AccountMfaJourney
      controller={controller}
      settingsContent={settingsPage?.content}
      passwordRecoveryHref={placement.passwordRecoveryHref}
      deferSettingsConceal={!!requestLogout}
      onExit={async () => {
        const flowBinding = controller.getFlowBinding()
        const contextSession = controller.getSessionIntent() ?? settingsPage?.contextSession
        async function exit() {
          try {
            if (flowBinding)
              await apiClient.post(placement.apiBase, {
                action: 'cancel',
                operationId: crypto.randomUUID(),
                flowBinding,
              })
            else if (contextSession)
              await apiClient.post(placement.logoutPath, undefined, {
                headers: { 'x-amcore-context-session': contextSession },
              })
            const restart = placement.loginHref.replace(/\/login$/, '/sign-in-again')
            router.replace(`${restart}?entryId=${crypto.randomUUID()}`)
          } finally {
            queryClient.clear()
          }
        }
        if (requestLogout && contextSession && !flowBinding) {
          await requestLogout(async () => {
            controller.conceal()
            await exit()
          }, contextSession)
        } else await exit()
      }}
      onComplete={() => {
        const view = controller.getSnapshot().view
        if (view?.kind === 'flow' && view.purpose === 'rotate_codes') {
          void controller.resetToSettings()
          return
        }
        if (view?.kind === 'flow' && view.invitationFlowId) {
          router.replace(
            frontendAuthPath(
              placement.apiBase === '/auth/mfa' ? 'site' : 'admin',
              `/invite/flow/${view.invitationFlowId}`
            )
          )
        } else if (view?.kind === 'flow' && view.consoleReturn) {
          router.replace(view.consoleReturn.href, { locale: view.consoleReturn.locale })
        } else if (view?.kind === 'flow' && view.returnTo) {
          router.replace(productAdminReturnPath(view.returnTo), { locale: view.returnTo.locale })
        } else router.replace(placement.completeHref)
      }}
    />
  )
}
