import type { ReactNode } from 'react'

import { OrganizationAccessFrame } from '@/_app/organization-access'
import { ClientMessages } from '@/i18n/client-message-boundary'
import { SiteAccountMenu } from '@/widgets/account-menu'

export const dynamic = 'force-dynamic'

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <OrganizationAccessFrame
      headerEnd={
        <ClientMessages namespaces={['financePreview']}>
          <SiteAccountMenu />
        </ClientMessages>
      }
    >
      {children}
    </OrganizationAccessFrame>
  )
}
