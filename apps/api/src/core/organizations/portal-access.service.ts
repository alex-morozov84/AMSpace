import { createHash } from 'node:crypto'

import { Injectable } from '@nestjs/common'

import { type PortalAccess, type PortalApp, portalAppSchema } from '@amcore/shared'

import { ForbiddenException } from '../../common/exceptions/index.js'
import type { Prisma } from '../../generated/prisma/client.js'
import { PrismaService } from '../../prisma/index.js'

import { INITIAL_ORGANIZATION_KEY } from './establishment-result.js'

type PortalRole = PortalApp | 'owner'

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
    select: {
      roles: { select: { role: { select: { id: true, organizationId: true, isSystem: true } } } },
    },
  })
  const roles = new Set(
    member?.roles
      .map(({ role }) => role)
      .filter((role) => role.organizationId === organizationId && role.isSystem)
      .map((role) => role.id)
  )
  const owner = roles.has(portalRoleId(organizationId, 'owner'))
  return {
    owner,
    apps: portalAppSchema.options.filter(
      (app) => owner || roles.has(portalRoleId(organizationId, app))
    ),
  }
}

@Injectable()
export class PortalAccessService {
  constructor(private readonly prisma: PrismaService) {}

  async read(userId: string): Promise<PortalAccess> {
    const organizationId = await readPortalOrganizationId(this.prisma)
    const access = organizationId
      ? await readPortalAccess(this.prisma, organizationId, userId)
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
  if (!(await readPortalAccess(db, organizationId, userId)).owner)
    throw new ForbiddenException('AMSpace owner access is required')
}

export async function assertPortalRoleChanges(
  db: Pick<Prisma.TransactionClient, 'orgMember'>,
  organizationId: string,
  actorId: string,
  changed: string[]
): Promise<void> {
  if (changed.includes(portalRoleId(organizationId, 'owner')))
    throw new ForbiddenException('AMSpace ownership requires trusted setup')
  if (changed.some((id) => isPortalAppRole(organizationId, id)))
    await assertPortalOwner(db, organizationId, actorId)
}
