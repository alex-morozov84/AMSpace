import { portalAdministrationHandlers } from '@/_app/product-admin'

export async function POST(
  request: Request,
  { params }: { params: Promise<{ orgId: string; userId: string }> }
) {
  const { orgId, userId } = await params
  return portalAdministrationHandlers.update(request, orgId, userId)
}
