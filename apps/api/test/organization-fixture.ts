import type { INestApplication } from '@nestjs/common'

import type { CreateOrganizationInput } from '@amcore/shared'

import { TokenService } from '../src/core/auth/token.service.js'
import { canonicalAdmin } from '../src/core/organizations/canonical-admin.js'
import { writeEstablishedOrganization } from '../src/core/organizations/establishment-write.js'
import { generatedOrganizationSlug } from '../src/core/organizations/organization-creation.service.js'
import type { Organization } from '../src/generated/prisma/client.js'
import { PrismaService } from '../src/prisma/index.js'

export async function prepareOrganization(
  app: INestApplication,
  accessToken: string,
  { name, slug }: CreateOrganizationInput
): Promise<Organization> {
  const { sub: userId } = app.get(TokenService).verifyAccessToken(accessToken)
  return app.get(PrismaService).$transaction(async (tx) => {
    const adminRoleId = await canonicalAdmin(tx)
    const baseSlug = generatedOrganizationSlug(name)
    const availableSlug =
      slug ??
      ((await tx.organization.findUnique({ where: { slug: baseSlug }, select: { id: true } }))
        ? generatedOrganizationSlug(name, true)
        : baseSlug)
    const { organization } = await writeEstablishedOrganization(
      tx,
      userId,
      adminRoleId,
      { name, slug: availableSlug },
      { id: userId, source: 'bootstrap-cli' }
    )
    return organization
  })
}
