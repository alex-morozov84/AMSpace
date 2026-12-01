import { createHash } from 'node:crypto'

import { Injectable } from '@nestjs/common'

import {
  type PortalAccess,
  type PortalApp,
  portalAppSchema,
  type RequestPrincipal,
} from '@amcore/shared'

import { ForbiddenException } from '../../common/exceptions/index.js'
import type { Prisma } from '../../generated/prisma/client.js'
import { PrismaService } from '../../prisma/index.js'

import { INITIAL_ORGANIZATION_KEY } from './establishment-result.js'
import { appsFromPortalPermissions, portalMembershipSelect } from './portal-permissions.js'

type PortalRole = PortalApp | 'owner'
export const portalRoles = ['owner', ...portalAppSchema.options] as const

export function portalRoleId(organizationId: string, role: PortalRole): string {
  const scope = createHash('sha256').update(organizationId).digest('hex')
  return `amspace-${scope}-${role}`
}

export async function readPortalAccess(
  db: Pick<Prisma.TransactionClient, 'orgMember'>,
  organizationId: string,
  userId: string
): Promise<Omit<PortalAccess, 'administrationAllowed'>> {
  const member = await db.orgMember.findUnique({
    where: { userId_organizationId: { userId, organizationId } },
    select: portalMembershipSelect,
  })
  return {
    owner: portalRoleIds(member, organizationId).includes(portalRoleId(organizationId, 'owner')),
    apps: appsFromPortalPermissions(
      member,
      organizationId,
      new Set(portalRoles.map((role) => portalRoleId(organizationId, role)))
    ),
  }
}

type MembershipRoles = {
  roles: { role: { id: string; organizationId: string | null; isSystem: boolean } }[]
} | null

export function portalRoleIds(member: MembershipRoles, organizationId: string): string[] {
  return (member?.roles ?? [])
    .map(({ role }) => role)
    .filter((role) => role.organizationId === organizationId && role.isSystem)
    .map(({ id }) => id)
}

export async function readPortalRoleIds(
  db: Pick<Prisma.TransactionClient, 'orgMember'>,
  organizationId: string,
  userId: string
): Promise<string[]> {
  const member = await db.orgMember.findUnique({
    where: { userId_organizationId: { userId, organizationId } },
    select: {
      roles: { select: { role: { select: { id: true, organizationId: true, isSystem: true } } } },
    },
  })
  return portalRoleIds(member, organizationId)
}

@Injectable()
export class PortalAccessService {
  constructor(private readonly prisma: PrismaService) {}

  async read(
    userId: string,
    db: Pick<Prisma.TransactionClient, 'organizationBootstrapResult' | 'orgMember'> = this.prisma
  ): Promise<PortalAccess> {
    const organizationId = await readPortalOrganizationId(db)
    const access = organizationId
      ? await readPortalAccess(db, organizationId, userId)
      : { owner: false, apps: [] }
    return { ...access, administrationAllowed: access.owner }
  }
}

export async function readPortalOrganizationId(
  db: Pick<Prisma.TransactionClient, 'organizationBootstrapResult'>
): Promise<string | undefined> {
  const result = await db.organizationBootstrapResult.findUnique({
    where: { key: INITIAL_ORGANIZATION_KEY },
    select: { organizationId: true },
  })
  return result?.organizationId
}

export async function assertStaffSessionOwner(
  db: Pick<Prisma.TransactionClient, 'organizationBootstrapResult' | 'orgMember'>,
  userId: string
): Promise<void> {
  const organizationId = await readPortalOrganizationId(db)
  if (!organizationId) throw new ForbiddenException('AMSpace owner access is required')
  await assertPortalOwner(db, organizationId, userId)
}

export function isPortalAppRole(organizationId: string, id: string): boolean {
  return portalAppSchema.options.some((app) => portalRoleId(organizationId, app) === id)
}

export async function assertPortalOwner(
  db: Pick<Prisma.TransactionClient, 'orgMember'>,
  organizationId: string,
  userId: string
): Promise<void> {
  if (
    !(await readPortalRoleIds(db, organizationId, userId)).includes(
      portalRoleId(organizationId, 'owner')
    )
  )
    throw new ForbiddenException('AMSpace owner access is required')
}

export async function assertPortalRoleChanges(
  db: Pick<Prisma.TransactionClient, 'orgMember'>,
  organizationId: string,
  actor: RequestPrincipal,
  changed: string[]
): Promise<void> {
  if (changed.includes(portalRoleId(organizationId, 'owner')))
    throw new ForbiddenException('AMSpace ownership requires trusted setup')
  if (changed.some((id) => isPortalAppRole(organizationId, id)))
    await assertPortalAdministrationActor(db, organizationId, actor)
}

export async function assertPortalAdministrationActor(
  db: Pick<Prisma.TransactionClient, 'orgMember'>,
  organizationId: string,
  actor: RequestPrincipal
): Promise<void> {
  if (actor.type !== 'jwt' || actor.staffSession !== true)
    throw new ForbiddenException('AMSpace requires a personal staff session')
  await assertPortalOwner(db, organizationId, actor.sub)
}
