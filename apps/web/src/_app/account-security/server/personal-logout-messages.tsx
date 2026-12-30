import type { ReactNode } from 'react'

import { ClientMessages } from '@/i18n/client-message-boundary'

export function PersonalLogoutMessages({ children }: { children: ReactNode }) {
  return <ClientMessages namespaces={['financePreview']}>{children}</ClientMessages>
}
