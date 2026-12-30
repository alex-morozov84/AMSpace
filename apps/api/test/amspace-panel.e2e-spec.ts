import { randomUUID } from 'node:crypto'

import { jest } from '@jest/globals'
import request from 'supertest'

import { createInvitationOperationId, WEB_FRONTEND_HEADERS as frontend } from '@amcore/shared'

import { resolveFrontendPlacement } from '../src/core/frontend-context/frontend-placement.js'
import { OrganizationSetupOperations } from '../src/core/organizations/organization-setup-operations.js'
import { portalRoleId } from '../src/core/organizations/portal-access.service.js'
import { setupPortalRoles } from '../src/core/organizations/portal-setup.js'
import { EnvService } from '../src/env/env.service.js'

import { prepareAccount, signInFixtureAccount } from './account-fixture'
import { staffBrowser, transportKey } from './coin-staff.fixture'
import { type E2ETestContext, seedSystemRoles, setupE2ETest, teardownE2ETest } from './helpers'

let ctx: E2ETestContext
beforeAll(async () => {
  jest.replaceProperty(process, 'env', { ...process.env, WEB_FRONTEND_CONTEXT_KEY: transportKey })
  ctx = await setupE2ETest()
  await seedSystemRoles(ctx.prisma)
}, 120000)
afterAll(async () => {
  try {
    if (ctx) await teardownE2ETest(ctx)
  } finally {
    jest.restoreAllMocks()
  }
}, 120000)

it('requires live staff, owner and team admission before reading or writing portal data', async () => {
  const db = ctx.prisma
  const email = 'panel-owner@example.test',
    password = 'StrongP@ss123'
  const direct = await signInFixtureAccount(ctx.app, { email, password })
  const owner = await db.user.update({
    where: { emailCanonical: email },
    data: { emailVerified: true },
  })
  await new OrganizationSetupOperations(db, false).bootstrap({
    name: 'Panel',
    slug: 'panel',
    adminUserId: owner.id,
  })
  const { organizationId, memberId, adminGrantId } =
    await db.organizationBootstrapResult.findFirstOrThrow()
  await setupPortalRoles(db, organizationId, owner.id)
  const guest = await prepareAccount(ctx.app, { email: 'panel-guest@example.test', password })
  const member = await db.orgMember.create({ data: { organizationId, userId: guest.id } })
  const { proof, accessToken } = await staffBrowser(ctx, email, password)
  const api = request(ctx.app.getHttpServer())
  const path = '/organizations/' + organizationId + '/portal'
  const { placementFingerprint } = resolveFrontendPlacement(ctx.app.get(EnvService))
  const headers = {
    ...proof,
    [frontend.frontend]: 'admin',
    [frontend.placement]: placementFingerprint,
    [frontend.key]: transportKey,
  }
  const staff = (req: request.Test) => req.set(headers).auth(accessToken, { type: 'bearer' })
  const snapshot = async () =>
    Promise.all([
      db.organization.findUniqueOrThrow({
        where: { id: organizationId },
        select: { aclVersion: true },
      }),
      db.memberRole.findMany({ orderBy: { id: 'asc' } }),
      db.orgInvite.count(),
      db.invitationOperation.count(),
    ])
  const before = await snapshot()
  const grant = {
    expectedMemberId: member.id,
    expectedAclVersion: before[0].aclVersion,
    apps: ['finance'],
  }
  const read = await staff(api.get(path)).expect(200)
  expect(read.body.members).toContainEqual(expect.objectContaining({ email: guest.email }))
  await api.get(path).auth(direct.body.accessToken, { type: 'bearer' }).expect(403)
  await api
    .patch(path + '/members/' + guest.id)
    .auth(direct.body.accessToken, { type: 'bearer' })
    .send(grant)
    .expect(403)
  expect(await snapshot()).toEqual(before)
  const adminGrant = await db.memberRole.findUniqueOrThrow({ where: { id: adminGrantId } })
  const foreign = await db.organization.create({ data: { name: 'Foreign', slug: randomUUID() } })
  const other = await db.orgMember.create({
    data: { organizationId: foreign.id, userId: owner.id },
  })
  await db.memberRole.create({ data: { memberId: other.id, roleId: adminGrant.roleId } })
  const withOtherMembership = await snapshot()
  const refused = await staff(api.get('/organizations/' + foreign.id + '/portal'))
  expect([403, 404]).toContain(refused.status)
  expect(refused.text).not.toContain(guest.email)
  expect(await snapshot()).toEqual(withOtherMembership)
  await staff(api.patch(path + '/members/' + guest.id))
    .send(grant)
    .expect(204)
  const updated = await snapshot()
  expect(updated[0].aclVersion).toBe(before[0].aclVersion + 1)
  expect(updated[1]).toContainEqual(
    expect.objectContaining({
      memberId: member.id,
      roleId: portalRoleId(organizationId, 'finance'),
    })
  )
  const invite = (address: string) =>
    staff(api.post(path + '/invitations'))
      .set('X-Invitation-Operation-Id', createInvitationOperationId())
      .send({ email: address, apps: ['finance'] })
  await invite('allowed@example.test').expect(202)
  expect(await db.orgInvite.count()).toBe(before[2] + 1)
  expect(await db.invitationOperation.count()).toBe(before[3] + 1)
  const invitation = await db.orgInvite.findFirstOrThrow({
    where: { email: 'allowed@example.test' },
  })
  const revoke = () =>
    api
      .delete('/organizations/' + organizationId + '/invites/' + invitation.id)
      .query({ expectedGeneration: invitation.generation })
      .set('X-Invitation-Operation-Id', createInvitationOperationId())
  const remove = () =>
    api
      .delete('/organizations/' + organizationId + '/members/' + guest.id)
      .query({ expectedMemberId: member.id })
  const key = await db.apiKey.create({
    data: {
      userId: guest.id,
      organizationId,
      name: 'Panel fixture',
      shortToken: 'panel...',
      keyHash: 'fake-verifier',
      salt: 'fake-salt',
      scopes: ['read:User'],
    },
  })
  const readKey = () => db.apiKey.findUniqueOrThrow({ where: { id: key.id } })
  const readInvite = () => db.orgInvite.findUniqueOrThrow({ where: { id: invitation.id } })
  const granted = await snapshot()
  await remove().auth(direct.body.accessToken, { type: 'bearer' }).expect(403)
  await revoke().auth(direct.body.accessToken, { type: 'bearer' }).expect(403)
  expect(await readKey()).toEqual(key)
  expect(await readInvite()).toEqual(invitation)
  expect(await snapshot()).toEqual(granted)
  await db.memberRole.delete({ where: { id: adminGrantId } })
  await db.organization.update({
    where: { id: organizationId },
    data: { aclVersion: { increment: 1 } },
  })
  const restricted = await snapshot()
  const denied = await staff(api.get(path)).expect(403)
  expect(denied.text).not.toContain(guest.email)
  await staff(api.patch(path + '/members/' + guest.id))
    .send({ ...grant, apps: ['numismatics'], expectedAclVersion: restricted[0].aclVersion })
    .expect(403)
  await invite('blocked@example.test').expect(403)
  await staff(revoke()).expect(403)
  await staff(remove()).expect(403)
  expect(await readKey()).toEqual(key)
  expect(await db.orgMember.findUnique({ where: { id: member.id } })).toEqual(member)
  expect(await readInvite()).toEqual(invitation)
  expect(await snapshot()).toEqual(restricted)
  await db.memberRole.create({ data: adminGrant })
  await db.organization.update({
    where: { id: organizationId },
    data: { aclVersion: { increment: 1 } },
  })
  await staff(revoke()).expect(204)
  expect((await readInvite()).revokedAt).toBeInstanceOf(Date)
  const version = (await snapshot())[0].aclVersion
  await staff(remove()).expect(204)
  expect((await snapshot())[0].aclVersion).toBe(version + 1)
  expect(await db.orgMember.findUnique({ where: { id: member.id } })).toBeNull()
  expect(await readKey()).toMatchObject({
    keyHash: null,
    salt: null,
    revokedAt: expect.any(Date),
    revocationReason: 'membership_removed',
  })
  await db.memberRole.deleteMany({
    where: { memberId, roleId: portalRoleId(organizationId, 'owner') },
  })
  await staff(api.get(path)).expect(401)
})
