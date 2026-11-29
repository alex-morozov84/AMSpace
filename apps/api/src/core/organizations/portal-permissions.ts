import { Action, type PortalApp, portalAppSchema, Subject } from '@amcore/shared'

import { ForbiddenException } from '../../common/exceptions/index.js'
import type { Prisma } from '../../generated/prisma/client.js'

export const portalSubjects = {
  finance: Subject.FinanceApp,
  numismatics: Subject.NumismaticsApp,
} as const satisfies Record<PortalApp, Subject>

export function assertPortalPermissionIsManaged(subject: string): void {
  if (subject === Subject.FinanceApp || subject === Subject.NumismaticsApp)
    throw new ForbiddenException('AMSpace application permissions require trusted setup')
}

export const portalMembershipSelect = {
  roles: {
    select: {
      role: {
        select: {
          id: true,
          organizationId: true,
          isSystem: true,
          permissions: {
            select: {
              permission: {
                select: {
                  action: true,
                  subject: true,
                  organizationId: true,
                  inverted: true,
                  fields: true,
                  conditions: true,
                },
              },
            },
          },
        },
      },
    },
  },
} as const satisfies Prisma.OrgMemberSelect

type Membership = Prisma.OrgMemberGetPayload<{ select: typeof portalMembershipSelect }>
type PortalRule = Membership['roles'][number]['role']['permissions'][number]['permission']

export function appsFromPortalPermissions(
  member: Membership | null,
  organizationId: string,
  protectedRoleIds: ReadonlySet<string>
): PortalApp[] {
  const rules = (member?.roles ?? []).flatMap(({ role }) =>
    role.organizationId === organizationId || (role.isSystem && role.organizationId === null)
      ? role.permissions.map(({ permission }) => ({
          permission,
          managed: role.isSystem && protectedRoleIds.has(role.id),
        }))
      : []
  )
  return portalAppSchema.options.filter((app) => {
    const subject = portalSubjects[app]
    return (
      rules.some(
        ({ permission, managed }) =>
          managed &&
          permission.organizationId === organizationId &&
          permission.subject === subject &&
          permission.action === Action.Read &&
          !permission.inverted &&
          isWholeAppRule(permission)
      ) &&
      !rules.some(
        ({ permission }) =>
          (permission.organizationId === organizationId || permission.organizationId === null) &&
          permission.subject === subject &&
          permission.inverted &&
          (permission.action === Action.Read || permission.action === Action.Manage) &&
          isWholeAppRule(permission)
      )
    )
  })
}

export function isWholeAppRule(permission: PortalRule): boolean {
  return permission.fields.length === 0 && permission.conditions === null
}
