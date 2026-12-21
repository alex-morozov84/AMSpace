import type { ReactNode } from 'react'

import { PortalSessionBoundary } from '@/_app/organization-access'
import { ClientMessages } from '@/i18n/client-message-boundary'
import { SessionShell } from '@/shared/ui/session-admission.server'

export default function PortalLayout({ children }: { children: ReactNode }) {
  return (
    <ClientMessages namespaces={['dashboard']}>
      <SessionShell>
        <PortalSessionBoundary>{children}</PortalSessionBoundary>
      </SessionShell>
    </ClientMessages>
  )
}
