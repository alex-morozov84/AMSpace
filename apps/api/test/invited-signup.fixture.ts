import { randomBytes, randomUUID } from 'node:crypto'

import { mfaCredential } from '../src/core/auth/mfa/mfa-secrets.js'
import { mfaDatabaseClock } from '../src/core/auth/mfa/mfa-transaction.js'
import { invitationSecretHash } from '../src/core/invitations/invitation-credential.js'
import type { PrismaService } from '../src/prisma/index.js'

export async function prepareInvitedSignup(
  prisma: PrismaService,
  email: string
): Promise<Record<string, string>> {
  const organization = await prisma.organization.create({
    data: { name: 'Registration invitation', slug: randomUUID() },
  })
  const role = await prisma.role.create({
    data: { name: 'Recipient', organizationId: organization.id },
  })
  const expiresAt = new Date((await mfaDatabaseClock(prisma)).getTime() + 900_000)
  const invite = await prisma.orgInvite.create({
    data: {
      organizationId: organization.id,
      email,
      emailCanonical: email.toLowerCase(),
      tokenHash: randomUUID(),
      expiresAt,
      roleIntents: {
        create: {
          ordinal: 0,
          requestedRoleId: role.id,
          liveRoleId: role.id,
          roleNameAtIssue: role.name,
        },
      },
    },
  })
  const credential = mfaCredential()
  await prisma.invitationContinuation.create({
    data: {
      credentialHash: invitationSecretHash(credential),
      inviteId: invite.id,
      generation: invite.generation,
      expiresAt,
    },
  })
  const attemptId = randomBytes(16).toString('base64url')
  return {
    'x-invitation-continuation': credential,
    'x-invitation-attempt-id': attemptId,
    'x-invitation-auth-attempt-id': attemptId,
    'x-invitation-handoff-key': mfaCredential(),
  }
}
