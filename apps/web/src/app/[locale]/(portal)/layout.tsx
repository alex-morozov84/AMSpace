import type { ReactNode } from 'react'

import { PortalSessionBoundary } from '@/_app/organization-access'
import { ClientMessages } from '@/i18n/client-message-boundary'

export default function PortalLayout({ children }: { children: ReactNode }) {
  return (
    <ClientMessages namespaces={['dashboard']}>
      <PortalSessionBoundary>{children}</PortalSessionBoundary>
    </ClientMessages>
  )
}
