import { Injectable } from '@nestjs/common'
import type { z } from 'zod'

import {
  type portalAdministrationSchema,
  type PortalApp,
  portalAppSchema,
  type portalMemberGrantSchema,
  type RequestPrincipal,
} from '@amcore/shared'

import { ForbiddenException, NotFoundException } from '../../common/exceptions/index.js'
import { EnvService } from '../../env/env.service.js'
import { PrismaService } from '../../prisma/index.js'

import { MemberRoleSetService } from './member-role-set.service.js'
import { assertPortalOwner, isPortalAppRole, portalRoleId } from './portal-access.service.js'

function appsFor(orgId: string, ids: string[]): PortalApp[] {
  return portalAppSchema.options.filter((app) => ids.includes(portalRoleId(orgId, app)))
}

@Injectable()
export class PortalAdministrationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly env: EnvService,
    private readonly memberRoles: MemberRoleSetService
  ) {}

  async authorize(orgId: string, principal: RequestPrincipal): Promise<void> {
    const slug = this.env.get('AMSPACE_ORGANIZATION_SLUG')
    if (principal.type !== 'jwt' || !slug) throw new ForbiddenException()
    const organization = await this.prisma.organization.findUnique({
      where: { slug },
      select: { id: true },
    })
    if (organization?.id !== orgId) throw new ForbiddenException()
    await assertPortalOwner(this.prisma, orgId, principal.sub)
  }

  async read(
    orgId: string,
    principal: RequestPrincipal
  ): Promise<z.infer<typeof portalAdministrationSchema>> {
    await this.authorize(orgId, principal)
    const org = await this.prisma.organization.findUniqueOrThrow({
      where: { id: orgId },
      select: {
        aclVersion: true,
        members: {
          where: { userId: { not: principal.sub } },
          orderBy: { id: 'asc' },
          select: {
            id: true,
            userId: true,
            user: { select: { email: true } },
            roles: { select: { roleId: true } },
          },
        },
        invites: {
          where: { frontendDestination: 'site', placementFingerprint: { not: null } },
          orderBy: { issuedAt: 'desc' },
          take: 100,
          select: {
            id: true,
            email: true,
            acceptedAt: true,
            revokedAt: true,
            expiresAt: true,
            roleIntents: { select: { requestedRoleId: true } },
          },
        },
      },
    })
    const now = new Date()
    return {
      aclVersion: org.aclVersion,
      members: org.members.map(({ id, userId, user, roles }) => ({
        id,
        userId,
        email: user.email,
        apps: appsFor(
          orgId,
          roles.map((role) => role.roleId)
        ),
      })),
      invitations: org.invites.map(
        ({ id, email, acceptedAt, revokedAt, expiresAt, roleIntents }) => ({
          id,
          email,
          state: acceptedAt
            ? 'accepted'
            : revokedAt
              ? 'revoked'
              : expiresAt <= now
                ? 'expired'
                : 'pending',
          apps: appsFor(
            orgId,
            roleIntents.map((role) => role.requestedRoleId)
          ),
        })
      ),
    }
  }

  async update(
    orgId: string,
    userId: string,
    input: z.infer<typeof portalMemberGrantSchema>,
    principal: RequestPrincipal
  ): Promise<void> {
    await this.authorize(orgId, principal)
    if (userId === principal.sub) throw new ForbiddenException()
    const member = await this.prisma.orgMember.findUnique({
      where: { userId_organizationId: { userId, organizationId: orgId } },
      select: { roles: { select: { roleId: true } } },
    })
    if (!member) throw new NotFoundException('Member')
    const retained = member.roles
      .map((role) => role.roleId)
      .filter((id) => !isPortalAppRole(orgId, id))
    await this.memberRoles.replace(
      orgId,
      userId,
      {
        expectedMemberId: input.expectedMemberId,
        expectedAclVersion: input.expectedAclVersion,
        roleIds: [...retained, ...input.apps.map((app) => portalRoleId(orgId, app))],
      },
      principal
    )
  }
}
