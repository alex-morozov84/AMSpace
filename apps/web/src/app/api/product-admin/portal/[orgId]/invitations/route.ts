import { portalAdministrationHandlers } from '@/_app/product-admin'

export async function POST(request: Request, { params }: { params: Promise<{ orgId: string }> }) {
  return portalAdministrationHandlers.invite(request, (await params).orgId)
}
