import { SiteAccountMenu } from '@/_app/site-account-menu'
import { PortalSettings } from '@/_pages/portal'

export const dynamic = 'force-dynamic'

export default function SettingsPage() {
  return <PortalSettings accountMenu={<SiteAccountMenu />} />
}
