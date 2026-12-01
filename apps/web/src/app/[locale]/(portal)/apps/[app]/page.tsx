import { SiteAccountMenu } from '@/_app/site-account-menu'
import { PortalApplication } from '@/_pages/portal'

export const dynamic = 'force-dynamic'

export default function PortalApplicationPage({ params }: { params: Promise<{ app: string }> }) {
  return <PortalApplication params={params} accountMenu={<SiteAccountMenu />} />
}
