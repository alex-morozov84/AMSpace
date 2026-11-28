import { portalAppSchema } from '@amcore/shared'

import { ForbiddenException } from '../../common/exceptions/index.js'

import { canonicalAdmin } from './canonical-admin.js'
import {
  type EstablishmentDatabase,
  establishmentTransaction,
} from './establishment-transaction.js'
import { lockOrganizationMembers } from './organization-mutation-lock.js'
import { portalRoleId } from './portal-access.service.js'

const names = {
  owner: 'AMSpace Owner',
  finance: 'Finance',
  numismatics: 'Numismatics',
} as const

export function setupPortalRoles(
  db: EstablishmentDatabase,
  orgId: string,
  userId: string
): Promise<{ status: 'configured'; organizationId: string }> {
  return establishmentTransaction(db, async (tx) => {
    await lockOrganizationMembers(tx, orgId)
    const admin = await canonicalAdmin(tx)
    const member = await tx.orgMember.findFirst({
      where: {
        organizationId: orgId,
        userId,
        user: { emailVerified: true },
        roles: { some: { roleId: admin } },
      },
      select: { id: true },
    })
    if (!member) throw new ForbiddenException('A verified organization administrator is required')
    const ownerRoleId = portalRoleId(orgId, 'owner')
    const previous = await tx.memberRole.findFirst({
      where: { roleId: ownerRoleId, memberId: { not: member.id } },
    })
    if (previous) throw new ForbiddenException('AMSpace already has a different owner')
    for (const kind of ['owner', ...portalAppSchema.options] as const) {
      const id = portalRoleId(orgId, kind)
      const role = await tx.role.upsert({
        where: { id },
        update: {},
        create: { id, name: names[kind], organizationId: orgId, isSystem: true },
      })
      if (!role.isSystem || role.organizationId !== orgId || role.name !== names[kind])
        throw new ForbiddenException('AMSpace role configuration does not match')
    }
    await tx.memberRole.upsert({
      where: { memberId_roleId: { memberId: member.id, roleId: ownerRoleId } },
      update: {},
      create: { memberId: member.id, roleId: ownerRoleId },
    })
    return { status: 'configured', organizationId: orgId }
  })
}
