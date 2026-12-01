import type { ReactNode } from 'react'

import { OrganizationAccessFrame } from '@/_app/organization-access'
import { SiteAccountMenu } from '@/_app/site-account-menu'
import { ClientMessages } from '@/i18n/client-message-boundary'

export const dynamic = 'force-dynamic'

export default function PersonalSessionsLayout({ children }: { children: ReactNode }) {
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
