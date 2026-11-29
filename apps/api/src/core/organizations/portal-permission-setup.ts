import { Action, portalAppSchema, Subject } from '@amcore/shared'

import { ForbiddenException } from '../../common/exceptions/index.js'
import type { Prisma } from '../../generated/prisma/client.js'

import type { EstablishmentTx } from './establishment-transaction.js'
import { portalRoleId, portalRoleIds, portalRoles } from './portal-access.service.js'
import {
  appsFromPortalPermissions,
  isWholeAppRule,
  portalMembershipSelect,
  portalSubjects,
} from './portal-permissions.js'

const conflict = (): ForbiddenException =>
  new ForbiddenException('AMSpace application permission upgrade conflicts with existing access')

export async function setupPortalPermissions(
  tx: EstablishmentTx,
  organizationId: string,
  compare: boolean
): Promise<boolean> {
  const members = compare ? await readMembers(tx, organizationId) : []
  let changed = false
  for (const app of portalAppSchema.options) {
    const id = portalRoleId(organizationId, app) + '-open'
    const subject = portalSubjects[app]
    const roleIds = [portalRoleId(organizationId, 'owner'), portalRoleId(organizationId, app)]
    const existing = await tx.permission.findMany({
      where: { OR: [{ id }, { organizationId, subject }] },
      include: { roles: { select: { roleId: true } } },
    })
    if (existing.length > 1) throw conflict()
    const rule = existing[0]
    if (
      rule &&
      (rule.id !== id ||
        rule.subject !== subject ||
        rule.action !== Action.Read ||
        rule.organizationId !== organizationId ||
        rule.inverted ||
        !isWholeAppRule(rule) ||
        rule.roles.some(({ roleId }) => !roleIds.includes(roleId)))
    )
      throw conflict()
    if (!rule) {
      await tx.permission.create({ data: { id, subject, action: Action.Read, organizationId } })
      changed = true
    }
    const links = await tx.rolePermission.createMany({
      data: roleIds.map((roleId) => ({ roleId, permissionId: id })),
      skipDuplicates: true,
    })
    changed ||= links.count > 0
  }
  if (compare) await assertAccessPreserved(tx, organizationId, members)
  return changed
}

type Member = Prisma.OrgMemberGetPayload<{ select: typeof portalMembershipSelect & { id: true } }>

function readMembers(tx: EstablishmentTx, organizationId: string): Promise<Member[]> {
  return tx.orgMember.findMany({
    where: { organizationId },
    select: { id: true, ...portalMembershipSelect },
  })
}

async function assertAccessPreserved(
  tx: EstablishmentTx,
  organizationId: string,
  before: Member[]
): Promise<void> {
  const ownerId = portalRoleId(organizationId, 'owner')
  const managed = new Set(portalRoles.map((role) => portalRoleId(organizationId, role)))
  const after = new Map(
    (await readMembers(tx, organizationId)).map((member) => [member.id, member])
  )
  if (before.length !== after.size) throw conflict()
  for (const member of before) {
    const roles = portalRoleIds(member, organizationId)
    const oldApps = portalAppSchema.options.filter(
      (app) => roles.includes(ownerId) || roles.includes(portalRoleId(organizationId, app))
    )
    const updated = after.get(member.id)
    if (!updated) throw conflict()
    // A legacy whole-organization veto needs operator review before changing the access policy.
    if (
      oldApps.length &&
      member.roles.some(({ role }) =>
        role.permissions.some(
          ({ permission }) =>
            (permission.organizationId === organizationId || permission.organizationId === null) &&
            permission.subject === Subject.All &&
            permission.inverted &&
            (permission.action === Action.Read || permission.action === Action.Manage) &&
            (permission.fields.length === 0 ||
              (permission.fields.length === 1 && permission.fields[0] === '*')) &&
            (permission.conditions === null ||
              (typeof permission.conditions === 'object' &&
                !Array.isArray(permission.conditions) &&
                Object.keys(permission.conditions).length === 0))
        )
      )
    )
      throw conflict()
    if (oldApps.join(',') !== appsFromPortalPermissions(updated, organizationId, managed).join(','))
      throw conflict()
  }
}
