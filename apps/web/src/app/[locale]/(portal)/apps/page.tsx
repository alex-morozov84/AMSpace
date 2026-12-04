import { SiteAccountMenu } from '@/_app/site-account-menu'
import { PortalHome } from '@/_pages/portal'

export const dynamic = 'force-dynamic'

export default function ApplicationsPage() {
  return <PortalHome accountMenu={<SiteAccountMenu />} explicitList />
}
