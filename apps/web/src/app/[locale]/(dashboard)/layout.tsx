import type { ReactNode } from 'react'

import { OrganizationAccessFrame } from '@/_app/organization-access'
import { SiteAccountMenu } from '@/_app/site-account-menu'
import { ClientMessages } from '@/i18n/client-message-boundary'
import { SessionShell } from '@/shared/ui/session-admission.server'
import { SessionBanner } from '@/widgets/account-menu'

export const dynamic = 'force-dynamic'

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <SessionShell>
      <OrganizationAccessFrame
        headerEnd={
          <ClientMessages namespaces={['financePreview']}>
            <SiteAccountMenu />
          </ClientMessages>
        }
      >
        <SessionBanner />
        {children}
      </OrganizationAccessFrame>
    </SessionShell>
  )
}
