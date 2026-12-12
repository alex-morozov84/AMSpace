import { randomUUID } from 'node:crypto'

import { ConfigService } from '@nestjs/config'
import { JwtService } from '@nestjs/jwt'
import request from 'supertest'

import { Action, coerceSupportedLocale, Subject } from '@amcore/shared'

import type { EstablishmentDatabase } from '../src/core/organizations/establishment-transaction'
import { OrganizationSetupOperations } from '../src/core/organizations/organization-setup-operations'
import { portalRoleId } from '../src/core/organizations/portal-access.service'
import { setupPortalRoles } from '../src/core/organizations/portal-setup'
import { StorageService } from '../src/infrastructure/storage/index'

import { signInFixtureAccount } from './account-fixture'
import {
  cleanDatabase,
  cleanOrgData,
  type E2ETestContext,
  seedSystemRoles,
  setupE2ETest,
  teardownE2ETest,
} from './helpers'
import { loginDomainOperator } from './operator-auth.fixture.js'
import { prepareOrganization } from './organization-fixture'

describe('Organization establishment (e2e)', () => {
  let context: E2ETestContext
  let token: string
  let userId: string
  const intent = { name: 'Ромашка', slug: 'romashka' }
  const http = () => request(context.app.getHttpServer())
  const setup = () => new OrganizationSetupOperations(context.prisma, false)

  beforeAll(async () => {
    context = await setupE2ETest()
    await seedSystemRoles(context.prisma)
  }, 120000)
  afterAll(async () => {
    await teardownE2ETest(context)
  }, 120000)
  beforeEach(async () => {
    await cleanOrgData(context.prisma)
    await cleanDatabase(context.prisma, context.cache, context.throttlerStorage)
    const response = await signInFixtureAccount(context.app, {
      email: 'creator@example.test',
      password: 'StrongP@ss123',
    })
    token = response.body.accessToken
    userId = context.app.get(JwtService).verify(token).sub
  })

  it('preserves T001 role assignments across the application permission upgrade', async () => {
    const db = context.prisma
    const access = (credential = token) =>
      http().get('/portal/access').auth(credential, { type: 'bearer' }).expect(200)
    expect((await access()).body).toEqual({ owner: false, apps: [], administrationAllowed: false })
    await db.user.update({ where: { id: userId }, data: { emailVerified: true } })
    await setup().bootstrap({ ...intent, adminUserId: userId })
    const initial = await db.organizationBootstrapResult.findFirstOrThrow()
    const { organizationId } = initial
    expect((await access()).body.apps).toEqual([])
    const roleIds = (['owner', 'finance', 'numismatics'] as const).map((kind) =>
      portalRoleId(organizationId, kind)
    )
    await db.role.createMany({
      data: roleIds.map((id, index) => ({
        id,
        name: ['AMSpace Owner', 'Finance', 'Numismatics'][index]!,
        isSystem: true,
        organizationId,
      })),
    })
    const guest = await signInFixtureAccount(context.app, {
      email: 'portal-guest@example.test',
      password: 'StrongP@ss123',
    })
    const guestToken = guest.body.accessToken
    const guestId = context.app.get(JwtService).verify(guestToken).sub
    const guestMember = await db.orgMember.create({ data: { userId: guestId, organizationId } })
    await db.memberRole.createMany({
      data: [
        { memberId: initial.memberId, roleId: roleIds[0]! },
        { memberId: guestMember.id, roleId: roleIds[1]! },
      ],
    })
    const organization = () => db.organization.findUniqueOrThrow({ where: { id: organizationId } })
    const grants = () => db.rolePermission.count({ where: { roleId: { in: roleIds } } })
    const originalVersion = (await organization()).aclVersion
    await db.orgInvite.create({
      data: {
        organizationId,
        emailCanonical: 'portal-pending@example.test',
        email: 'portal-pending@example.test',
        tokenHash: 't001-test-invitation-hash',
        expiresAt: new Date(Date.now() + 60_000),
        roleIntents: {
          create: {
            ordinal: 0,
            requestedRoleId: roleIds[1]!,
            liveRoleId: roleIds[1]!,
            roleNameAtIssue: 'Finance',
          },
        },
      },
    })
    const snapshot = async () => ({
      assignments: await db.memberRole.findMany({
        orderBy: [{ memberId: 'asc' }, { roleId: 'asc' }],
      }),
      invitations: await db.orgInvite.findMany({
        orderBy: { id: 'asc' },
        include: { roleIntents: { orderBy: { ordinal: 'asc' } } },
      }),
      permissions: await db.permission.findMany({ orderBy: { id: 'asc' } }),
      links: await db.rolePermission.findMany({
        orderBy: [{ roleId: 'asc' }, { permissionId: 'asc' }],
      }),
      aclVersion: (await organization()).aclVersion,
    })
    for (const action of [Action.Read, Action.Manage]) {
      for (const fields of [[], ['*']]) {
        for (const conditions of [undefined, {}]) {
          const deny = await db.permission.create({
            data: {
              organizationId,
              action,
              subject: Subject.All,
              inverted: true,
              fields,
              conditions,
              roles: { create: { roleId: roleIds[1]! } },
            },
          })
          const before = await snapshot()
          await expect(setupPortalRoles(db, organizationId, userId)).rejects.toMatchObject({
            status: 403,
          })
          expect(await snapshot()).toEqual(before)
          await db.permission.delete({ where: { id: deny.id } })
        }
      }
    }
    const collision = await db.permission.create({
      data: { organizationId, action: Action.Read, subject: Subject.NumismaticsApp },
    })
    const beforeCollision = await snapshot()
    await expect(setupPortalRoles(db, organizationId, userId)).rejects.toMatchObject({
      status: 403,
    })
    expect(await snapshot()).toEqual(beforeCollision)
    await db.permission.delete({ where: { id: collision.id } })

    await setupPortalRoles(db, organizationId, userId)
    expect(await grants()).toBe(4)
    expect((await organization()).aclVersion).toBe(originalVersion + 1)
    expect((await access()).body.apps).toEqual(['finance', 'numismatics'])
    expect((await access(guestToken)).body.apps).toEqual(['finance'])
    await setupPortalRoles(db, organizationId, userId)
    expect(await grants()).toBe(4)
    expect((await organization()).aclVersion).toBe(originalVersion + 1)

    await db.rolePermission.deleteMany({ where: { roleId: roleIds[1]! } })
    expect(
      await db.memberRole.count({ where: { memberId: guestMember.id, roleId: roleIds[1]! } })
    ).toBe(1)
    expect((await access(guestToken)).body.apps).toEqual([])
    expect((await access()).body.apps).toEqual(['finance', 'numismatics'])
    await setupPortalRoles(db, organizationId, userId)
    expect((await access(guestToken)).body.apps).toEqual(['finance'])
  })

  it('frees a visible attachment slot after an interrupted upload and resumes safely', async () => {
    const db = context.prisma
    await db.user.update({ where: { id: userId }, data: { emailVerified: true } })
    await setup().bootstrap({ ...intent, adminUserId: userId })
    const { organizationId } = await db.organizationBootstrapResult.findFirstOrThrow()
    await setupPortalRoles(db, organizationId, userId)

    const operationId = randomUUID()
    await http()
      .post('/finance/operations')
      .auth(token, { type: 'bearer' })
      .send({
        id: operationId,
        kind: 'expense',
        occurredAt: '2026-11-30T12:00:00.000Z',
        amountMinor: 1234,
        currency: 'RUB',
        category: null,
        needsReview: true,
        merchant: null,
        description: null,
        note: null,
      })
      .expect(201)

    const file = Buffer.from('%PDF-1.7\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n', 'latin1')
    const attachments = '/finance/operations/' + operationId + '/attachments'
    const putFile = (fileId: string) =>
      http()
        .put(attachments + '/' + fileId)
        .auth(token, { type: 'bearer' })
        .attach('file', file, 'receipt.pdf')
    const readyIds = Array.from({ length: 4 }, () => randomUUID())
    await db.financeAttachment.createMany({
      data: readyIds.map((id) => ({
        id,
        operationId,
        ownerId: userId,
        name: 'seeded.pdf',
        contentType: 'application/pdf',
        sizeBytes: file.length,
        contentHash: '0'.repeat(64),
        storageKey: `finance-attachments/${userId}/${operationId}/${id}`,
        state: 'ready',
      })),
    })
    const interruptedId = randomUUID()
    const storage = context.app.get(StorageService)
    const storageUpload = import.meta.jest
      .spyOn(storage, 'upload')
      .mockRejectedValueOnce(new Error('Fixture storage upload interrupted'))
    try {
      await putFile(interruptedId).expect(500)
      expect(storageUpload).toHaveBeenCalledTimes(1)
      const pending = await db.financeAttachment.findFirstOrThrow({ where: { id: interruptedId } })
      expect(pending.state).toBe('pending')
    } finally {
      storageUpload.mockRestore()
    }
    const replacementId = randomUUID()
    const replacement = await putFile(replacementId).expect(200)
    await putFile(replacementId).expect(200, replacement.body)
    await putFile(interruptedId).expect(409)
    const afterRetry = await http().get(attachments).auth(token, { type: 'bearer' }).expect(200)
    expect(afterRetry.body.items.map(({ id }: { id: string }) => id).sort()).toEqual(
      [...readyIds, replacementId].sort()
    )
    await http()
      .delete(attachments + '/' + replacementId)
      .auth(token, { type: 'bearer' })
      .expect(204)
    const resumed = await putFile(interruptedId).expect(200)
    await putFile(interruptedId).expect(200, resumed.body)
    const afterResume = await http().get(attachments).auth(token, { type: 'bearer' }).expect(200)
    expect(afterResume.body.items.map(({ id }: { id: string }) => id).sort()).toEqual(
      [...readyIds, interruptedId].sort()
    )
  })

  it('scopes finance operations to the signed-in member and accepts a durable creation retry', async () => {
    const db = context.prisma
    await db.user.update({ where: { id: userId }, data: { emailVerified: true } })
    await setup().bootstrap({ ...intent, adminUserId: userId })
    const { organizationId } = await db.organizationBootstrapResult.findFirstOrThrow()
    await setupPortalRoles(db, organizationId, userId)

    const guest = await signInFixtureAccount(context.app, {
      email: 'finance-guest@example.test',
      password: 'StrongP@ss123',
    })
    const guestToken = guest.body.accessToken
    const guestId = context.app.get(JwtService).verify(guestToken).sub
    const member = await db.orgMember.create({ data: { userId: guestId, organizationId } })
    const roleId = portalRoleId(organizationId, 'finance')
    const operations = '/finance/operations'
    const list = (credential: string) => http().get(operations).auth(credential, { type: 'bearer' })
    await list(guestToken).expect(403)
    await db.memberRole.create({ data: { memberId: member.id, roleId } })

    const input = {
      id: randomUUID(),
      kind: 'expense',
      occurredAt: '2026-11-30T12:00:00.000+03:00',
      amountMinor: 1234,
      currency: 'RUB',
      category: null,
      needsReview: true,
      merchant: null,
      description: null,
      note: null,
    }
    const add = (credential: string, operation: object = input) =>
      http().post(operations).auth(credential, { type: 'bearer' }).send(operation)
    const first = await add(guestToken).expect(201)
    expect(first.body).toEqual({ ...input, tripId: null, occurredAt: '2026-11-30T09:00:00.000Z' })
    await add(guestToken).expect(201, first.body)
    await add(guestToken, { ...input, amountMinor: 1 }).expect(409)
    await list(guestToken).expect(200, { items: [first.body], next: null })
    await list(token).expect(200, { items: [], next: null })

    const { id, ...fields } = input
    const path = operations + '/' + id
    await http().patch(path).auth(token, { type: 'bearer' }).send(fields).expect(404)
    await http().delete(path).auth(token, { type: 'bearer' }).expect(404)
    await add(token, { ...input, id: randomUUID(), amountMinor: 2000 }).expect(201)
    await list(guestToken).expect(200, { items: [first.body], next: null })
    const updated = await http()
      .patch(path)
      .auth(guestToken, { type: 'bearer' })
      .send({ ...fields, amountMinor: 2300 })
      .expect(200)
    expect(updated.body.amountMinor).toBe(2300)
    await add(guestToken).expect(201, updated.body)
    await http().delete(path).auth(guestToken, { type: 'bearer' }).expect(204)
    await add(guestToken).expect(404)
    await list(guestToken).expect(200, { items: [], next: null })

    {
      const tagged = {
        ...input,
        id: randomUUID(),
        category: 'Cafe',
        needsReview: false,
        tags: [{ name: 'Family' }, { name: 'Gifts' }],
      }
      const saved = await add(guestToken, tagged).expect(201)
      await add(guestToken, tagged).expect(201, saved.body)
      const [family, gifts] = saved.body.tags as { id: string; name: string }[]
      const legacy = await list(guestToken).expect(200)
      expect(legacy.body.items[0].id).toBe(tagged.id)
      expect(legacy.body.items[0]).not.toHaveProperty('tags')
      const listWithTags = () =>
        http()
          .get(operations + '?includeTags=true')
          .auth(guestToken, { type: 'bearer' })
      expect((await listWithTags().expect(200)).body.items[0].tags).toHaveLength(2)
      const { id: taggedId, tags: _originalTags, ...taggedFields } = tagged
      const updateWithoutChangingTags = (query = '') =>
        http()
          .patch(operations + '/' + taggedId + query)
          .auth(guestToken, { type: 'bearer' })
          .send(taggedFields)
          .expect(200)
      expect((await updateWithoutChangingTags()).body).not.toHaveProperty('tags')
      expect((await updateWithoutChangingTags('?includeTags=true')).body.tags).toEqual(
        saved.body.tags
      )
      const query = '?tag=' + family!.id + '&tag=' + gifts!.id
      const filtered = await http()
        .get(operations + '/totals' + query)
        .auth(guestToken, { type: 'bearer' })
        .expect(200)
      expect(filtered.body).toEqual({ income: '0', expense: '1234', count: 1 })
      const report = await http()
        .get(operations + '/monthly-report' + query)
        .auth(guestToken, { type: 'bearer' })
        .expect(200)
      expect(report.body.tagBreakdown).toEqual([{ category: 'Cafe', expense: '1234' }])
      const match = await http()
        .get(operations + '/totals' + query + '&query=caFE')
        .auth(guestToken, { type: 'bearer' })
        .expect(200)
      expect(match.body.count).toBe(1)
      const miss = await http()
        .get(operations + '/totals' + query + '&query=missing')
        .auth(guestToken, { type: 'bearer' })
        .expect(200)
      expect(miss.body.count).toBe(0)
      const tagPath = '/finance/tags/' + family!.id
      await http()
        .patch(tagPath)
        .auth(token, { type: 'bearer' })
        .send({ name: 'Private' })
        .expect(404)
      await http()
        .patch(tagPath)
        .auth(guestToken, { type: 'bearer' })
        .send({ name: 'Daughter' })
        .expect(200)
      await http().delete(tagPath).auth(guestToken, { type: 'bearer' }).expect(204)
      await http()
        .patch('/finance/tags/' + gifts!.id)
        .auth(guestToken, { type: 'bearer' })
        .send({ name: 'Алёна' })
        .expect(200)
      const found = await http()
        .get('/finance/tags?query=' + encodeURIComponent('алена'))
        .auth(guestToken, { type: 'bearer' })
        .expect(200)
      expect(found.body.items).toEqual([{ id: gifts!.id, name: 'Алёна' }])
      const queued = { ...tagged, id: randomUUID(), tags: [{ id: family!.id }, { id: gifts!.id }] }
      const synced = await add(guestToken, queued).expect(201)
      expect(synced.body.tags).toEqual([{ id: gifts!.id, name: 'Алёна' }])
      const attachmentId = randomUUID()
      const photo = Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAADUlEQVQI12NgYGBgAAAABQABXvMqOgAAAABJRU5ErkJggg==',
        'base64'
      )
      const upload = () =>
        http()
          .put(operations + '/' + queued.id + '/attachments/' + attachmentId)
          .auth(guestToken, { type: 'bearer' })
          .attach('file', photo, { filename: 'receipt.png', contentType: 'image/png' })
      await upload().expect(200)
      await add(guestToken, queued).expect(201, synced.body)
      await upload().expect(200)
      const afterSync = await listWithTags().expect(200)
      const syncedRows = afterSync.body.items.filter((row: { id: string }) => row.id === queued.id)
      expect(syncedRows).toHaveLength(1)
      expect(syncedRows[0].attachments.map(({ id }: { id: string }) => id)).toEqual([attachmentId])
      await http()
        .delete(operations + '/' + queued.id)
        .auth(guestToken, { type: 'bearer' })
        .expect(204)
      const remaining = await listWithTags().expect(200)
      expect(remaining.body.items[0].tags).toEqual([{ id: gifts!.id, name: 'Алёна' }])
      const seededTags = Array.from({ length: 65 }, (_, i) => {
        const name = 'Ёж ' + String(i).padStart(2, '0')
        return { ownerId: guestId, name, nameKey: name.toLowerCase() }
      })
      await db.financeTag.createMany({ data: seededTags })
      const seen = new Set<string>()
      let after: string | undefined
      for (const count of [30, 30, 5]) {
        const args = new URLSearchParams({ query: 'еж' })
        if (after) args.set('after', after)
        const page = await http()
          .get('/finance/tags?' + args)
          .auth(guestToken, { type: 'bearer' })
          .expect(200)
        expect(page.body.items).toHaveLength(count)
        for (const item of page.body.items) seen.add(item.id)
        after = page.body.next
      }
      expect(after).toBeUndefined()
      expect(seen.size).toBe(65)
      await http()
        .get('/finance/tags?id=' + gifts!.id)
        .auth(guestToken, { type: 'bearer' })
        .expect(200, { items: [{ id: gifts!.id, name: 'Алёна' }] })

      await http()
        .delete(operations + '/' + tagged.id)
        .auth(guestToken, { type: 'bearer' })
        .expect(204)
    }

    const balances = '/finance/balances'
    const account = { id: randomUUID(), name: 'Cash', archived: false, groupId: null }
    const foreign = { id: randomUUID(), name: 'Savings', archived: false, groupId: null }
    const put = (credential: string, resource: string, value: object) =>
      http()
        .put(balances + '/' + resource)
        .auth(credential, { type: 'bearer' })
        .send(value)
    await put(guestToken, 'account', account).expect(200, account)
    await put(token, 'account', foreign).expect(200, foreign)
    await put(guestToken, 'account', { ...account, id: randomUUID(), name: 'cash' }).expect(409)
    const group = { id: randomUUID(), name: 'Everyday' }
    const foreignGroup = { id: randomUUID(), name: 'Private group' }
    await put(guestToken, 'group', group).expect(200, group)
    await put(token, 'group', foreignGroup).expect(200, foreignGroup)
    await put(guestToken, 'account', { ...account, groupId: foreignGroup.id }).expect(404)
    await put(guestToken, 'account', { ...account, groupId: group.id }).expect(200)
    const snapshot = {
      id: randomUUID(),
      capturedAt: '2026-11-30T09:00:00.000Z',
      note: null,
      balances: [{ accountId: account.id, amountMinor: 0 }],
    }
    await put(guestToken, 'snapshot', snapshot).expect(200, {
      ...snapshot,
      balances: [{ ...snapshot.balances[0], groupId: group.id }],
    })
    await put(guestToken, 'snapshot', {
      ...snapshot,
      balances: [{ accountId: foreign.id, amountMinor: 500 }],
    }).expect(404)
    const updatedSnapshot = {
      ...snapshot,
      balances: [{ accountId: account.id, amountMinor: -250, groupId: group.id }],
    }
    const archived = { ...account, archived: true }
    await put(guestToken, 'account', archived).expect(200, archived)
    await put(guestToken, 'snapshot', {
      ...updatedSnapshot,
      balances: [{ ...updatedSnapshot.balances[0], groupId: foreignGroup.id }],
    }).expect(200, updatedSnapshot)
    await http()
      .get(balances)
      .auth(guestToken, { type: 'bearer' })
      .expect(200, {
        accounts: [archived],
        groups: [group],
        snapshots: [updatedSnapshot],
      })
    await http()
      .get(balances)
      .auth(token, { type: 'bearer' })
      .expect(200, {
        accounts: [foreign],
        groups: [foreignGroup],
        snapshots: [],
      })

    const newAccount = { id: randomUUID(), name: 'New account', archived: false }
    await put(guestToken, 'account', newAccount).expect(200)
    const end = {
      ...snapshot,
      id: randomUUID(),
      capturedAt: '2026-11-30T10:00:00.000Z',
      balances: [
        { accountId: account.id, amountMinor: 3500 },
        { accountId: newAccount.id, amountMinor: 0 },
      ],
    }
    await put(guestToken, 'snapshot', end).expect(200)
    for (const [occurredAt, kind, amountMinor] of [
      [snapshot.capturedAt, 'expense', 9999],
      ['2026-11-30T09:30:00.000Z', 'income', 5000],
      [end.capturedAt, 'expense', 1250],
      ['2026-11-30T10:00:00.001Z', 'expense', 9999],
    ] as const) {
      await add(guestToken, { ...input, id: randomUUID(), occurredAt, kind, amountMinor }).expect(
        201
      )
    }
    const compare = (credential: string) =>
      http()
        .get(balances + '/comparison')
        .auth(credential, { type: 'bearer' })
        .query({ start: snapshot.id, end: end.id })
    const expectedComparison = {
      changeMinor: '3750',
      incomeMinor: '5000',
      expenseMinor: '1250',
      differenceMinor: '0',
      accountsChanged: true,
      operationCount: 2,
    }
    await compare(guestToken).expect(200, expectedComparison)
    await compare(token).expect(404)
    const detail = await list(guestToken)
      .query({ after: snapshot.capturedAt, through: end.capturedAt })
      .expect(200)
    expect(detail.body.items.map((row: { amountMinor: number }) => row.amountMinor)).toEqual([
      1250, 5000,
    ])

    const outside = await list(guestToken).query({ after: end.capturedAt }).expect(200)
    const precise = outside.body.items.find(
      ({ occurredAt }: { occurredAt: string }) => occurredAt === '2026-11-30T10:00:00.001Z'
    )
    expect(precise).toBeDefined()
    for (const note of [precise.note, 'Edited comment']) {
      const updated = await http()
        .patch(operations + '/' + precise.id)
        .auth(guestToken, { type: 'bearer' })
        .send({ ...fields, occurredAt: precise.occurredAt, amountMinor: precise.amountMinor, note })
        .expect(200)
      expect(updated.body.occurredAt).toBe(precise.occurredAt)
      expect(updated.body.note).toBe(note)
      await compare(guestToken).expect(200, expectedComparison)
    }

    const trip = {
      id: randomUUID(),
      name: 'Kazan',
      start: '2026-12-01',
      end: '2026-12-08',
      note: '',
    }
    const trips = '/finance/trips'
    const saveTrip = (credential: string, value: typeof trip) =>
      http().put(trips).auth(credential, { type: 'bearer' }).send(value)
    await saveTrip(guestToken, { ...trip, end: '2026-11-29' }).expect(400)
    await saveTrip(guestToken, trip).expect(200, trip)
    const secondTrip = { ...trip, id: randomUUID(), start: '2027-01-01', end: '2027-01-04' }
    await saveTrip(guestToken, secondTrip).expect(200, secondTrip)
    const linked = { ...input, id: randomUUID(), tripId: trip.id, accountId: account.id }
    await add(guestToken, { ...linked, accountId: foreign.id }).expect(404)
    await add(token, linked).expect(404)
    await add(guestToken, { ...linked, kind: 'income' }).expect(409)
    const receiptLinks = [
      'https://receipts.example.test/view?code=example',
      'https://store.example.test/receipt',
    ]
    await add(guestToken, { ...linked, receiptLinks: ['javascript:alert(1)'] }).expect(400)
    await add(guestToken, { ...linked, receiptLinks }).expect(201)
    await add(guestToken, { ...linked, receiptLinks }).expect(201)
    await add(guestToken, { ...linked, receiptLinks: [] }).expect(409)
    const { id: linkedId, ...linkedFields } = linked
    const savedLinks = await http()
      .patch(operations + '/' + linkedId)
      .auth(guestToken, { type: 'bearer' })
      .send(linkedFields)
      .expect(200)
    expect(savedLinks.body.receiptLinks).toEqual(receiptLinks)
    await list(token).query({ tripId: trip.id }).expect(200, { items: [], next: null })
    const tripOps = await list(guestToken).query({ tripId: trip.id }).expect(200)
    expect(tripOps.body.items.map((row: { id: string }) => row.id)).toEqual([linked.id])
    expect(tripOps.body.items[0].receiptLinks).toEqual(receiptLinks)
    expect(tripOps.body.items[0].accountId).toBe(account.id)
    await list(guestToken)
      .query({ kind: 'expense', accountId: account.id, tripScope: 'with', review: 'true' })
      .expect(200, tripOps.body)
    await list(guestToken)
      .query({ accountId: account.id, tripScope: 'without' })
      .expect(200, { items: [], next: null })

    await http().get(trips).auth(token, { type: 'bearer' }).expect(200, { items: [] })
    await http()
      .get(trips)
      .auth(guestToken, { type: 'bearer' })
      .expect(200, {
        items: [
          { ...secondTrip, expenseMinor: '0' },
          { ...trip, expenseMinor: '1234' },
        ],
      })

    const totals = operations + '/totals'
    await http()
      .get(totals)
      .auth(guestToken, { type: 'bearer' })
      .query({ kind: 'expense', accountId: account.id, tripScope: 'with' })
      .expect(200, { income: '0', expense: '1234', count: 1 })
    await http()
      .get(totals)
      .auth(token, { type: 'bearer' })
      .query({ accountId: account.id })
      .expect(200, { income: '0', expense: '0', count: 0 })

    await http()
      .get(operations + '/monthly-report')
      .auth(guestToken, { type: 'bearer' })
      .query({ kind: 'expense', accountId: account.id, tripScope: 'with' })
      .expect(200, {
        months: [{ month: '2026-11', income: '0', expense: '1234', count: 1 }],
        trips: [{ tripId: trip.id, month: '2026-11', expense: '1234', count: 1 }],
      })

    const file = Buffer.from('%PDF-1.7\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n', 'latin1')
    const attachments = operations + '/' + linked.id + '/attachments'
    const attachmentId = randomUUID()
    const attachment = attachments + '/' + attachmentId
    const upload = (credential: string, bytes: Buffer) =>
      http()
        .put(attachment)
        .auth(credential, { type: 'bearer' })
        .attach('file', bytes, 'receipt.pdf')
    await upload(token, file).expect(404)
    await upload(guestToken, Buffer.from('fake PDF')).expect(400)
    const savedAttachment = {
      id: attachmentId,
      name: 'receipt.pdf',
      contentType: 'application/pdf',
      previewStatus: 'unavailable',
      sizeBytes: file.length,
    }
    await upload(guestToken, file).expect(200, savedAttachment)
    const listedWithAttachment = await list(guestToken).query({ tripId: trip.id }).expect(200)
    expect(listedWithAttachment.body.items[0].attachments).toEqual([savedAttachment])
    await upload(guestToken, file).expect(200, savedAttachment)
    await upload(guestToken, Buffer.concat([file, Buffer.from('changed')])).expect(409)
    await http()
      .get(attachments)
      .auth(guestToken, { type: 'bearer' })
      .expect(200, { items: [savedAttachment] })
    await http().get(attachment).auth(token, { type: 'bearer' }).expect(404)
    const download = await http()
      .get(attachment)
      .auth(guestToken, { type: 'bearer' })
      .responseType('blob')
      .expect(200)
    expect(download.headers['content-disposition']).toContain('attachment')
    expect(download.body).toEqual(file)
    await http().delete(attachment).auth(guestToken, { type: 'bearer' }).expect(204)
    await http().get(attachment).auth(guestToken, { type: 'bearer' }).expect(404)
    await upload(guestToken, file).expect(404)

    const catalog = '/finance/catalog'
    const choice = { group: 'expense', value: 'Groceries', favorite: false }
    await add(guestToken, {
      ...input,
      id: randomUUID(),
      category: choice.value,
      merchant: 'Market',
      catalogCategory: true,
      catalogMerchant: true,
      needsReview: false,
    }).expect(201)
    await http().get(catalog).auth(token, { type: 'bearer' }).expect(200, { items: [] })
    const catalogItems = await http().get(catalog).auth(guestToken, { type: 'bearer' }).expect(200)
    expect(catalogItems.body.items).toEqual([
      choice,
      { group: 'merchant', value: 'Market', favorite: false },
      { group: 'merchant', value: 'Market', category: 'Groceries', favorite: false },
    ])
    const favorite = { ...choice, favorite: true }
    await http()
      .put(catalog + '/favorite')
      .auth(guestToken, { type: 'bearer' })
      .send(favorite)
      .expect(200, favorite)
    const savedCatalog = await http().get(catalog).auth(guestToken, { type: 'bearer' }).expect(200)
    expect(savedCatalog.body.items).toContainEqual(favorite)

    const place = { group: 'merchant', value: 'Market', category: 'Groceries', favorite: true }
    await http()
      .put(catalog + '/favorite')
      .auth(guestToken, { type: 'bearer' })
      .send({ ...place, category: 'groceries', value: 'MARKET' })
      .expect(200, place)
    await add(guestToken, {
      ...input,
      id: randomUUID(),
      category: 'Cafes',
      merchant: 'Market',
    }).expect(201)
    const scopedCatalog = await http().get(catalog).auth(guestToken, { type: 'bearer' }).expect(200)
    expect(scopedCatalog.body.items).toEqual(
      expect.arrayContaining([
        place,
        { ...place, category: 'Cafes', favorite: false },
        { group: 'merchant', value: 'Market', favorite: false },
      ])
    )
    await http().get(catalog).auth(token, { type: 'bearer' }).expect(200, { items: [] })

    {
      const catalogRequest = (method: 'get' | 'patch' | 'put' | 'delete', route: string) =>
        http()
          [method](catalog + route)
          .auth(guestToken, { type: 'bearer' })
      const foundCategory = await catalogRequest('get', '/entries?kind=expense&query=g').expect(200)
      const categoryId = foundCategory.body.items[0].id as string
      expect(foundCategory.body.items).toMatchObject([{ name: 'Groceries', favorite: true }])
      const foundPlace = await catalogRequest(
        'get',
        '/entries?kind=merchant&links=linked&relatedTo=' + categoryId
      ).expect(200)
      const placeId = foundPlace.body.items[0].id as string
      expect(foundPlace.body.items).toMatchObject([
        { name: 'Market', linked: true, favorite: true },
      ])
      const raceTarget = await db.financeCatalogChoice.create({
        data: { ownerId: guestId, group: 'expense', nameKey: 'merge-race', value: 'Merge-race' },
      })
      const renameRoute = catalog + '/rename'
      const command = { group: 'expense', from: 'Groceries', to: raceTarget.value }
      const preview = await http()
        .post(renameRoute + '/preview')
        .auth(guestToken, { type: 'bearer' })
        .send(command)
        .expect(200)
      expect(preview.body).not.toHaveProperty('destinationGroup')
      const groupId = randomUUID()
      await catalogRequest('put', '/groups').send({ id: groupId, name: 'Shopping' }).expect(200)
      await catalogRequest('patch', '/entries').send({ id: raceTarget.id, groupId }).expect(204)
      await http()
        .put(renameRoute)
        .auth(guestToken, { type: 'bearer' })
        .send({ ...command, expected: preview.body })
        .expect(409)
      await catalogRequest('patch', '/entries')
        .send({ id: raceTarget.id, groupId: null })
        .expect(204)

      await catalogRequest('patch', '/entries').send({ id: categoryId, groupId }).expect(204)
      const grouped = await catalogRequest('get', '/entries?kind=expense&query=shopping').expect(
        200
      )
      expect(grouped.body.items).toMatchObject([{ id: categoryId, groupId }])
      await catalogRequest('delete', '/groups?id=' + groupId).expect(204)
      const ungrouped = await catalogRequest('get', '/entries?kind=expense&query=groceries').expect(
        200
      )
      expect(ungrouped.body.items).toMatchObject([{ id: categoryId, groupId: null }])
      const link = { categoryId, placeId, linked: true, favorite: true }
      await catalogRequest('put', '/links')
        .send({ ...link, linked: false, favorite: false })
        .expect(204)
      const linkedEntries = () =>
        catalogRequest(
          'get',
          '/entries?kind=expense&links=linked&query=groceries&relatedTo=' + placeId
        )
      await linkedEntries().expect(200, { items: [], next: null })
      const journalBefore = await list(guestToken).expect(200)
      const savedExpense = journalBefore.body.items.find(
        (row: { category?: string; merchant?: string }) =>
          row.category === 'Groceries' && row.merchant === 'Market'
      )
      await http()
        .patch(operations + '/' + savedExpense.id)
        .auth(guestToken, { type: 'bearer' })
        .send({
          ...fields,
          category: 'Groceries',
          merchant: 'Market',
        })
        .expect(200)
      await linkedEntries().expect(200, { items: [], next: null })
      await catalogRequest('put', '/links').send(link).expect(204)
      await catalogRequest('patch', '/entries').send({ id: placeId, archived: true }).expect(204)
      await catalogRequest('get', '/entries?kind=merchant&query=market').expect(200, {
        items: [],
        next: null,
      })
      const archivedPlaces = await catalogRequest(
        'get',
        '/entries?kind=merchant&query=market&archived=true'
      ).expect(200)
      expect(archivedPlaces.body.items).toMatchObject([{ id: placeId, archived: true }])
      await catalogRequest('patch', '/entries').send({ id: placeId, archived: false }).expect(204)
      const seeded = Array.from({ length: 65 }, (_, i) => 'Ёмкость ' + String(i).padStart(2, '0'))
      await db.financeCatalogChoice.createMany({
        data: seeded.flatMap((value) => [
          { ownerId: guestId, group: 'merchant' as const, nameKey: value.toLowerCase(), value },
          { ownerId: guestId, group: 'expense' as const, nameKey: value.toLowerCase(), value },
          {
            ownerId: guestId,
            group: 'merchant' as const,
            nameKey: value.toLowerCase(),
            value,
            category: 'Groceries',
            categoryKey: 'groceries',
          },
        ]),
      })
      for (const [kind, related, mode] of [
        ['merchant', categoryId, 'linked'],
        ['expense', placeId, 'available'],
      ]) {
        const ids = new Set<string>()
        let after: string | null = null
        for (const count of [30, 30, 5]) {
          const params = new URLSearchParams({
            kind: kind!,
            relatedTo: related!,
            links: mode!,
            query: 'емкость',
          })
          if (after) params.set('after', after)
          const page = await catalogRequest('get', '/entries?' + params).expect(200)
          const items = page.body.items as { id: string; linked: boolean }[]
          expect(items).toHaveLength(count)
          expect(items.every(({ linked }) => linked === (mode === 'linked'))).toBe(true)
          items.forEach(({ id }) => ids.add(id))
          after = page.body.next
        }
        expect(ids.size).toBe(65)
        expect(after).toBeNull()
      }
      const quick = await catalogRequest(
        'get',
        '/entries?kind=merchant&quick=true&links=linked&relatedCategory=Groceries'
      ).expect(200)
      expect(quick.body.items).toHaveLength(30)
      expect(quick.body.items[0].name).toBe('Market')
      expect(quick.body.next).toBeNull()
      await db.financeCatalogChoice.deleteMany({
        where: { ownerId: guestId, value: { in: seeded } },
      })
    }

    {
      const explicit = {
        ...input,
        id: randomUUID(),
        category: 'Repair',
        merchant: 'Hardware',
        catalogCategory: true,
        catalogMerchant: true,
        needsReview: false,
      }
      const linkedPlace = {
        group: 'merchant',
        value: 'Hardware',
        category: 'Repair',
        favorite: false,
      }
      const entries = async () =>
        (await http().get(catalog).auth(guestToken, { type: 'bearer' }).expect(200)).body.items
      await add(guestToken, { ...explicit, attachMerchant: false }).expect(201)
      expect(await entries()).not.toContainEqual(linkedPlace)
      await add(guestToken, { ...explicit, id: randomUUID(), attachMerchant: true }).expect(201)
      expect(await entries()).toContainEqual(linkedPlace)
    }

    const previewRename = (credential: string, value: object) =>
      http()
        .post(catalog + '/rename/preview')
        .auth(credential, { type: 'bearer' })
        .send(value)
    const rename = (value: object) =>
      http()
        .put(catalog + '/rename')
        .auth(guestToken, { type: 'bearer' })
        .send(value)
    const renamePlace = { group: 'merchant', from: 'Market', to: 'Shop' }
    const renameImpact = { operations: 2, destination: 'Shop', merge: false }
    await previewRename(token, renamePlace).expect(404)
    await previewRename(guestToken, renamePlace).expect(200, renameImpact)
    await rename({ ...renamePlace, expected: { ...renameImpact, operations: 1 } }).expect(409)
    await rename({ ...renamePlace, expected: renameImpact }).expect(200, renameImpact)
    const listed = await list(guestToken).expect(200)
    expect(
      listed.body.items.filter((row: { merchant?: string }) => row.merchant === 'Shop')
    ).toHaveLength(2)

    const spare = { group: 'merchant', value: 'Shop duplicate', category: 'Cafes', favorite: true }
    await http()
      .put(catalog + '/favorite')
      .auth(guestToken, { type: 'bearer' })
      .send(spare)
      .expect(200, spare)
    const mergePlace = { group: 'merchant', from: spare.value, to: 'Shop' }
    const mergeImpact = { operations: 0, destination: 'Shop', merge: true }
    await previewRename(guestToken, mergePlace).expect(200, mergeImpact)
    await rename({ ...mergePlace, expected: mergeImpact }).expect(200, mergeImpact)

    const renameCategory = { group: 'expense', from: 'Groceries', to: 'Food' }
    const categoryImpact = { operations: 1, destination: 'Food', merge: false }
    await rename({ ...renameCategory, expected: categoryImpact }).expect(200, categoryImpact)
    const renamedCatalog = await http()
      .get(catalog)
      .auth(guestToken, { type: 'bearer' })
      .expect(200)
    expect(renamedCatalog.body.items).toEqual(
      expect.arrayContaining([
        { group: 'expense', value: 'Food', favorite: true },
        { group: 'merchant', value: 'Shop', category: 'Food', favorite: true },
        { group: 'merchant', value: 'Shop', category: 'Cafes', favorite: true },
      ])
    )
    expect(
      renamedCatalog.body.items.some((item: { value: string }) => item.value === spare.value)
    ).toBe(false)

    await db.financeOperation.createMany({
      data: Array.from({ length: 101 }, (_, index) => ({
        ownerId: guestId,
        id: randomUUID(),
        kind: 'expense',
        amountMinor: 100n,
        currency: 'RUB',
        occurredAt: new Date(index === 100 ? '2026-12-01T00:00:00Z' : '2026-11-30T00:00:00Z'),
        needsReview: true,
        tripId: trip.id,
      })),
    })
    const grouped = await http()
      .get(operations + '/monthly-report')
      .auth(guestToken, { type: 'bearer' })
      .query({ tripId: trip.id })
      .expect(200)
    expect(grouped.body.trips).toEqual([
      { tripId: trip.id, month: '2026-11', expense: '11234', count: 101 },
      { tripId: trip.id, month: '2026-12', expense: '100', count: 1 },
    ])
    const part = await list(guestToken).query({ tripId: trip.id }).expect(200)
    expect(part.body.items).toHaveLength(100)
    expect(part.body.next).not.toBeNull()

    await db.memberRole.deleteMany({ where: { memberId: member.id, roleId } })
    await list(guestToken).expect(403)
    await http().get(balances).auth(guestToken, { type: 'bearer' }).expect(403)
    await add(guestToken, { ...input, id: randomUUID() }).expect(403)
    await http().get(trips).auth(guestToken, { type: 'bearer' }).expect(403)
    await db.user.delete({ where: { id: guestId } })
    expect(await db.financeTrip.count({ where: { ownerId: guestId } })).toBe(0)
  })

  const create = (operationId?: string, input = intent) => {
    const req = http().post('/organizations').auth(token, { type: 'bearer' }).send(input)
    return operationId ? req.set('X-Organization-Creation-Id', operationId) : req
  }

  // These compatibility checks deliberately exercise AMCore's optional open policy.
  describe('AMCore self-service compatibility under explicit test overrides', () => {
    beforeEach(() => {
      context.app.get(ConfigService).set('ORG_SELF_SERVICE_CREATION_ENABLED', true)
      context.app.get(ConfigService).set('AUTH_PUBLIC_SIGNUP_ENABLED', true)
    })
    afterEach(() => {
      context.app.get(ConfigService).set('ORG_SELF_SERVICE_CREATION_ENABLED', false)
      context.app.get(ConfigService).set('AUTH_PUBLIC_SIGNUP_ENABLED', false)
    })

    it('preserves unverified bearer admission and legacy body stripping with explicit creation', async () => {
      const user = await context.prisma.user.findUniqueOrThrow({ where: { id: userId } })
      expect(user.emailVerified).toBe(false)
      const response = await http()
        .post('/organizations')
        .auth(token, { type: 'bearer' })
        .send({ ...intent, creatorId: 'someone-else', systemRole: 'SUPER_ADMIN', skipPolicy: true })
        .expect(201)
      expect(
        await context.prisma.orgMember.findFirst({
          where: { userId, organizationId: response.body.id },
        })
      ).not.toBeNull()
      expect(await context.prisma.user.findUnique({ where: { id: userId } })).toMatchObject({
        systemRole: 'USER',
      })
      expect(
        await context.prisma.auditLog.count({ where: { action: 'org.created', actorId: userId } })
      ).toBe(1)
    })

    it('deduplicates identified create, rejects changed intent, and returns current renamed metadata', async () => {
      const id = randomUUID()
      const first = await create(id).expect(201)
      await context.prisma.organization.update({
        where: { id: first.body.id },
        data: { name: 'Renamed' },
      })
      const replay = await create(id).expect(201)
      expect(replay.body).toMatchObject({ id: first.body.id, name: 'Renamed' })
      await create(id, { ...intent, name: 'Other' })
        .expect(409)
        .expect(({ body }) => expect(body.errorCode).toBe('ORGANIZATION_CREATION_INTENT_MISMATCH'))
      expect(await context.prisma.organization.count()).toBe(1)
      expect(
        await context.prisma.auditLog.count({ where: { action: 'org.created', actorId: userId } })
      ).toBe(1)
      const result = await http()
        .get(`/organizations/creation-results/${id}`)
        .auth(token, { type: 'bearer' })
        .expect(200)
      expect(result.headers['cache-control']).toContain('no-store')
      expect(result.body.organizationId).toBe(first.body.id)
    })

    it('does not restore a replaced grant or recreate a deleted organization', async () => {
      const id = randomUUID()
      await create(id).expect(201)
      const receipt = await context.prisma.organizationCreationResult.findUniqueOrThrow({
        where: { actorId_operationId: { actorId: userId, operationId: id } },
      })
      await context.prisma.memberRole.delete({ where: { id: receipt.adminGrantId } })
      await context.prisma.memberRole.create({
        data: { roleId: receipt.adminRoleId, memberId: receipt.memberId },
      })
      await create(id)
        .expect(409)
        .expect(({ body }) => expect(body.errorCode).toBe('ORGANIZATION_CREATION_RESULT_CHANGED'))
      await context.prisma.organization.delete({ where: { id: receipt.organizationId } })
      await create(id).expect(409)
      expect(await context.prisma.organization.count()).toBe(0)
      expect(await context.prisma.organizationCreationResult.count()).toBe(1)
    })

    it('keeps result recovery available when creation is disabled and never accepts a skip flag', async () => {
      const id = randomUUID()
      await create(id).expect(201)
      context.app.get(ConfigService).set('ORG_SELF_SERVICE_CREATION_ENABLED', false)
      await create(id).expect(403)
      await http()
        .get(`/organizations/creation-results/${id}`)
        .auth(token, { type: 'bearer' })
        .expect(200)
      await http()
        .get('/organizations/creation-policy')
        .auth(token, { type: 'bearer' })
        .expect(200, { selfServiceCreationEnabled: false })
      await http().get('/organizations/creation-policy').expect(401)
    })

    it('validates operation IDs and classifies explicit slug collisions consistently', async () => {
      await create('invalid').expect(400)
      await create(`${randomUUID()},${randomUUID()}`).expect(400)
      await create().expect(201)
      await create()
        .expect(409)
        .expect(({ body }) => expect(body.errorCode).toBe('CONFLICT'))
      const generated = await http()
        .post('/organizations')
        .auth(token, { type: 'bearer' })
        .send({ name: '🌷🌷' })
        .expect(201)
      expect(generated.body.slug).toMatch(/^organization-[0-9a-f]{8}$/)
    })

    it('keeps public signup, organization creation and staff membership independent in all four combinations', async () => {
      for (const signup of [true, false])
        for (const creation of [true, false]) {
          context.app.get(ConfigService).set('AUTH_PUBLIC_SIGNUP_ENABLED', signup)
          context.app.get(ConfigService).set('ORG_SELF_SERVICE_CREATION_ENABLED', creation)
          const registered = await http()
            .post('/auth/register')
            .send({ email: `buyer-${signup}-${creation}@example.test`, password: 'StrongP@ss123' })
            .expect(signup ? 201 : 403)
          expect(Boolean(registered.body.user?.id)).toBe(signup)
          expect(
            await context.prisma.orgMember.count({
              where: { userId: registered.body.user?.id ?? '<no-created-buyer>' },
            })
          ).toBe(0)
          const before = await context.prisma.organization.count()
          await create(randomUUID(), {
            name: 'Independent policy',
            slug: `company-${signup}-${creation}`,
          }).expect(creation ? 201 : 403)
          expect(await context.prisma.organization.count()).toBe(before + (creation ? 1 : 0))
        }
    })

    it('retains valid sid-less personal bearer creation admission', async () => {
      const legacy = context.app
        .get(JwtService)
        .sign({ sub: userId, email: 'creator@example.test', systemRole: 'USER' })
      await http().post('/organizations').auth(legacy, { type: 'bearer' }).send(intent).expect(201)
    })
  })

  it('rejects an otherwise valid organization API key on personal creation and setup routes', async () => {
    const operationId = randomUUID()
    const org = await prepareOrganization(context.app, token, intent)
    const key = await http()
      .post('/api-keys')
      .auth(token, { type: 'bearer' })
      .send({ name: 'Establishment boundary', organizationId: org.id, scopes: ['read:User'] })
      .expect(201)
    await http().get('/auth/me').auth(key.body.key, { type: 'bearer' }).expect(200)
    await http()
      .post('/organizations')
      .auth(key.body.key, { type: 'bearer' })
      .send({ name: 'Forbidden' })
      .expect(401)
    for (const path of [
      '/organizations/creation-policy',
      `/organizations/creation-results/${operationId}`,
      '/admin/organization-establishment/status',
    ])
      await http().get(path).auth(key.body.key, { type: 'bearer' }).expect(401)
    expect(await context.prisma.organization.count()).toBe(1)
  })

  it('reports missing runtime lock privileges as a deployment prerequisite without granting anything', async () => {
    await context.prisma.$executeRawUnsafe('CREATE ROLE t044_read_only NOLOGIN')
    try {
      await context.prisma.$executeRawUnsafe('GRANT USAGE ON SCHEMA core TO t044_read_only')
      await context.prisma.$executeRawUnsafe(
        'GRANT SELECT ON ALL TABLES IN SCHEMA core TO t044_read_only'
      )
      const db: EstablishmentDatabase = {
        $transaction: (work: (tx: unknown) => unknown, options: unknown) =>
          context.prisma.$transaction(async (tx) => {
            await tx.$executeRawUnsafe('SET LOCAL ROLE t044_read_only')
            return work(tx)
          }, options as never),
      } as EstablishmentDatabase
      await expect(
        new OrganizationSetupOperations(db, false).prepare({ email: 'denied@example.test' })
      ).rejects.toMatchObject({ errorCode: 'SETUP_NOT_READY' })
      expect(
        await context.prisma.user.count({ where: { emailCanonical: 'denied@example.test' } })
      ).toBe(0)
      expect(await context.prisma.organizationBootstrapResult.count()).toBe(0)
    } finally {
      await context.prisma.$executeRawUnsafe('DROP OWNED BY t044_read_only')
      await context.prisma.$executeRawUnsafe('DROP ROLE t044_read_only')
    }
  })

  it('initial setup prepares an ordinary account and closes preparation after atomic completion', async () => {
    const prepared = await setup().prepare({
      email: 'anna@example.test',
      locale: coerceSupportedLocale('ru'),
    })
    const user = await context.prisma.user.findUniqueOrThrow({ where: { id: prepared.userId } })
    expect(user).toMatchObject({
      systemRole: 'USER',
      passwordHash: null,
      emailVerified: false,
      locale: coerceSupportedLocale('ru'),
    })
    expect(await context.prisma.session.count({ where: { userId: user.id } })).toBe(0)
    expect(await context.prisma.orgMember.count({ where: { userId: user.id } })).toBe(0)
    const input = { ...intent, adminUserId: user.id }
    await expect(setup().bootstrap(input)).rejects.toMatchObject({
      errorCode: 'SETUP_EMAIL_UNVERIFIED',
    })
    // This fixture tests primary verified admission. The real generated-link journey has a separate mail/browser proof.
    await context.prisma.user.update({ where: { id: user.id }, data: { emailVerified: true } })
    const result = await setup().bootstrap(input)
    expect(result.status).toBe('created')
    expect((await setup().bootstrap(input)).status).toBe('already_completed')
    await expect(setup().prepare({ email: 'another@example.test' })).rejects.toMatchObject({
      errorCode: 'SETUP_CLOSED',
    })
    await expect(setup().prepare({ email: 'anna@example.test' })).rejects.toMatchObject({
      errorCode: 'SETUP_CLOSED',
    })
    expect(
      await context.prisma.user.count({ where: { emailCanonical: 'another@example.test' } })
    ).toBe(0)
    expect((await setup().status()).state).toBe('completed-intact')
    expect(await context.prisma.orgMember.count({ where: { userId } })).toBe(0)
    expect(await context.prisma.user.findUnique({ where: { id: user.id } })).toMatchObject({
      systemRole: 'USER',
    })
  })

  it('rejects preparation on nonempty/not-ready installations and preserves existing credentials', async () => {
    const original = await context.prisma.user.findUniqueOrThrow({ where: { id: userId } })
    const prepared = await setup().prepare({
      email: 'CREATOR@example.test',
      locale: coerceSupportedLocale('ru'),
    })
    expect(prepared).toMatchObject({ status: 'existing', userId })
    expect(await context.prisma.user.findUniqueOrThrow({ where: { id: userId } })).toEqual(original)
    await expect(
      new OrganizationSetupOperations(context.prisma, true).prepare({
        email: 'blocked@example.test',
      })
    ).rejects.toMatchObject({ errorCode: 'SETUP_NOT_READY' })
    await prepareOrganization(context.app, token, intent)
    await expect(setup().prepare({ email: 'blocked@example.test' })).rejects.toMatchObject({
      errorCode: 'SETUP_CLOSED',
    })
    expect((await setup().status()).state).toBe('existing-org-without-receipt')
  })

  it('retains initial completion through deletion, refusing any automatic restoration', async () => {
    await context.prisma.user.update({ where: { id: userId }, data: { emailVerified: true } })
    const input = { ...intent, adminUserId: userId }
    const result = await setup().bootstrap(input)
    await context.prisma.organization.delete({ where: { id: result.ids.organizationId } })
    expect((await setup().status()).state).toBe('completed-changed')
    await expect(setup().bootstrap(input)).rejects.toMatchObject({
      errorCode: 'SETUP_STATE_CHANGED',
    })
    await expect(setup().prepare({ email: 'new@example.test' })).rejects.toMatchObject({
      errorCode: 'SETUP_CLOSED',
    })
    await context.prisma.user.delete({ where: { id: userId } })
    expect(await context.prisma.organizationBootstrapResult.count()).toBe(1)
    expect((await setup().status()).state).toBe('completed-changed')
  })

  it('protected setup requires live SUPER_ADMIN and fresh mutations, without adding operator membership', async () => {
    const path = '/admin/organization-establishment'
    await http().get(`${path}/status`).auth(token, { type: 'bearer' }).expect(403)
    await context.prisma.user.update({ where: { id: userId }, data: { systemRole: 'SUPER_ADMIN' } })
    const login = await loginDomainOperator(context, {
      email: 'creator@example.test',
      password: 'StrongP@ss123',
    })
    token = login.body.accessToken
    await http()
      .get(`${path}/status`)
      .auth(token, { type: 'bearer' })
      .expect(200)
      .expect(({ body }) => expect(body.state).toBe('eligible-empty'))
    const account = await http()
      .post(`${path}/accounts/prepare`)
      .auth(token, { type: 'bearer' })
      .send({ email: 'staff@example.test' })
      .expect(200)
    await context.prisma.user.update({
      where: { id: account.body.userId },
      data: { emailVerified: true },
    })
    await http()
      .post(`${path}/bootstrap`)
      .auth(token, { type: 'bearer' })
      .send({ ...intent, adminUserId: account.body.userId })
      .expect(200)
    await http()
      .post(`${path}/accounts/prepare`)
      .auth(token, { type: 'bearer' })
      .send({ email: 'new@example.test' })
      .expect(409)
    await http()
      .get(`${path}/accounts/${userId}/status`)
      .auth(token, { type: 'bearer' })
      .expect(409)
    expect(await context.prisma.orgMember.count({ where: { userId } })).toBe(0)
    const principal = context.app.get(JwtService).verify(token)
    await context.prisma.authSessionFamily.update({
      where: { id: principal.fid },
      data: { revokedAt: new Date() },
    })
    await http().get(`${path}/status`).auth(token, { type: 'bearer' }).expect(409)
  })
})
