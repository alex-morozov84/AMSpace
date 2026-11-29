import { ForbiddenException } from '../../common/exceptions/index.js'

import { canonicalAdmin } from './canonical-admin.js'
import {
  type EstablishmentDatabase,
  establishmentTransaction,
} from './establishment-transaction.js'
import { lockOrganizationMembers } from './organization-mutation-lock.js'
import { portalRoleId, portalRoles, readPortalOrganizationId } from './portal-access.service.js'
import { setupPortalPermissions } from './portal-permission-setup.js'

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
    if ((await readPortalOrganizationId(tx)) !== orgId)
      throw new ForbiddenException('AMSpace requires the initial organization')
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
    const existingOwner = await tx.memberRole.findFirst({
      where: { roleId: ownerRoleId, memberId: member.id },
    })
    for (const kind of portalRoles) {
      const id = portalRoleId(orgId, kind)
      const role = await tx.role.upsert({
        where: { id },
        update: {},
        create: { id, name: names[kind], organizationId: orgId, isSystem: true },
      })
      if (!role.isSystem || role.organizationId !== orgId || role.name !== names[kind])
        throw new ForbiddenException('AMSpace role configuration does not match')
    }
    const permissionsChanged = await setupPortalPermissions(tx, orgId, Boolean(existingOwner))
    const grant = await tx.memberRole.createMany({
      data: { memberId: member.id, roleId: ownerRoleId },
      skipDuplicates: true,
    })
    if (grant.count || permissionsChanged) {
      await tx.organization.update({
        where: { id: orgId },
        data: { aclVersion: { increment: 1 } },
      })
    }
    if (grant.count) {
      await tx.auditLog.create({
        data: {
          action: 'org.member_roles_changed',
          actorType: 'SYSTEM',
          targetType: 'USER',
          targetId: userId,
          organizationId: orgId,
          metadata: { memberId: member.id, addedCount: 1, removedCount: 0, source: 'portal-setup' },
        },
      })
    }
    return { status: 'configured', organizationId: orgId }
  })
}
