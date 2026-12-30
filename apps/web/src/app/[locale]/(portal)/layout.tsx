import type { ReactNode } from 'react'

import { PortalSessionBoundary } from '@/_app/organization-access'
import { PortalTime } from '@/features/time-mode'
import { ClientMessages } from '@/i18n/client-message-boundary'
import { SessionShell } from '@/shared/ui/session-admission.server'

export default function PortalLayout({ children }: { children: ReactNode }) {
  return (
    <ClientMessages namespaces={['dashboard', 'timeMode']}>
      <SessionShell>
        <PortalSessionBoundary>
          <PortalTime>{children}</PortalTime>
        </PortalSessionBoundary>
      </SessionShell>
    </ClientMessages>
  )
}
