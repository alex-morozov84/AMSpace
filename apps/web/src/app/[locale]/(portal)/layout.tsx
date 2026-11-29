import type { ReactNode } from 'react'

import { ClientMessages } from '@/i18n/client-message-boundary'

export default function PortalLayout({ children }: { children: ReactNode }) {
  return <ClientMessages namespaces={['dashboard']}>{children}</ClientMessages>
}
