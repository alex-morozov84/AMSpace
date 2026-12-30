import { randomUUID } from 'node:crypto'

import { jest } from '@jest/globals'
import { JwtService } from '@nestjs/jwt'
import request from 'supertest'

import { SystemRole } from '@amcore/shared'

import { ArchiveService } from '../src/core/numismatics/archive.service'
import { OrganizationSetupOperations } from '../src/core/organizations/organization-setup-operations'
import { portalRoleId } from '../src/core/organizations/portal-access.service'
import { setupPortalRoles } from '../src/core/organizations/portal-setup'
import { bindStaffForTest } from '../src/core/organizations/staff-principal.test-support'

import { signInFixtureAccount } from './account-fixture'
import { checkDelay } from './coin-delay.fixture'
import { checkPages } from './coin-gallery.fixture'
import { restoreCoins } from './coin-restore.fixture'
import { checkStaffArchive, transportKey } from './coin-staff.fixture'
import { checkCleanup } from './coin-worker.fixture'
import { type E2ETestContext, seedSystemRoles, setupE2ETest, teardownE2ETest } from './helpers'

describe('Private coin archive', () => {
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
  it('preserves originals and history across retries, conflicting moves and access changes', async () => {
    const db = ctx.prisma
    const account = async (email: string) => {
      const { body } = await signInFixtureAccount(ctx.app, { email, password: 'StrongP@ss123' })
      return {
        token: body.accessToken as string,
        id: ctx.app.get(JwtService).verify(body.accessToken).sub as string,
      }
    }
    const owner = await account('coins@example.test')
    const guest = await account('guest@example.test')
    await db.user.update({ where: { id: owner.id }, data: { emailVerified: true } })
    await new OrganizationSetupOperations(db, false).bootstrap({
      name: 'Archive',
      slug: 'archive',
      adminUserId: owner.id,
    })
    const { organizationId, memberId } = await db.organizationBootstrapResult.findFirstOrThrow()
    await setupPortalRoles(db, organizationId, owner.id)
    const http = request(ctx.app.getHttpServer())
    const read = (who = owner, path = '') =>
      http.get('/numismatics' + path).auth(who.token, { type: 'bearer' })
    const write = (input: object, who = owner) =>
      http.put('/numismatics').auth(who.token, { type: 'bearer' }).send(input)
    await read(guest).expect(403)
    const member = await db.orgMember.create({ data: { organizationId, userId: guest.id } })
    await db.memberRole.create({
      data: { memberId: member.id, roleId: portalRoleId(organizationId, 'numismatics') },
    })
    await write({ action: 'create' }, guest).expect(403)
    expect((await read().expect(200)).body.exists).toBe(false)
    await write({ action: 'create' }).expect(200)
    await read(guest).expect(403)
    const placeId = randomUUID()
    const place = { action: 'place', id: placeId, name: 'Tray', kind: 'tray', parentId: null }
    await write(place).expect(200)
    const id = randomUUID(),
      photo = randomUUID(),
      extra = randomUUID()
    const png = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
      'base64'
    )
    const upload = (key: string, bytes = png) =>
      http
        .put('/numismatics/uploads/' + id + '/' + key)
        .query({ kind: 'new', placeId })
        .auth(owner.token, { type: 'bearer' })
        .attach('file', bytes, 'test.png')
    await upload(photo, Buffer.from('bad')).expect(400)
    expect(await db.coinBatch.count()).toBe(0)
    await upload(photo).expect(200)
    await checkStaffArchive(ctx, photo, 'coins@example.test', 'StrongP@ss123')
    const staff = bindStaffForTest({
      type: 'jwt',
      sub: owner.id,
      systemRole: SystemRole.User,
      browserBound: true,
    })
    const archive = ctx.app.get(ArchiveService)
    await expect(async () => archive.read(staff)).rejects.toMatchObject({ status: 403 })
    await expect(archive.download(staff, photo, 'small')).rejects.toMatchObject({ status: 403 })
    const copiedStaff = { ...staff }
    await expect(async () => archive.read(copiedStaff)).rejects.toMatchObject({ status: 403 })
    await expect(archive.download(copiedStaff, photo, 'small')).rejects.toMatchObject({
      status: 403,
    })
    await read(owner).expect(200)
    await read(guest, '/photos/' + photo + '/small').expect(403)
    await read(owner, '/photos/' + photo + '/small')
      .expect('Content-Type', /image\/webp/)
      .expect(200)
    await upload(photo).expect(200)
    await upload(extra, Buffer.from('bad')).expect(400)
    expect((await read()).body.drafts[0].photos).toHaveLength(1)
    await upload(extra).expect(200)
    const selection = {
      revision: randomUUID(),
      placeId,
      position: '3',
      original: true,
      choices: [
        { id: photo, role: 'back' },
        { id: extra, role: 'skip' },
      ],
      details: {
        title: 'Trial',
        country: '',
        year: '',
        denomination: '',
        condition: '',
        source: '',
        contributor: '',
        note: '',
      },
    }
    const pause = { action: 'pause', id, selection, previous: null }
    await write(pause).expect(200)
    await write(pause).expect(200)
    expect((await read()).body.drafts[0].selection).toEqual(selection)
    await write({ ...pause, selection: { ...selection, revision: randomUUID() } }).expect(409)
    await read(owner, '/photos/' + photo + '/medium').expect(200)
    const expected = [photo, extra].map((id) => ({ id, state: 'ready' }))
    await write({ action: 'discard', id, previous: null, expected }).expect(409)
    await write({
      action: 'discard',
      id,
      previous: selection.revision,
      expected: expected.slice(0, 1),
    }).expect(409)
    const finish = {
      expected,
      previous: selection.revision,
      action: 'finish',
      id,
      command: randomUUID(),
      files: [{ id: photo, role: 'front' }],
      original: true,
      position: '3',
    }
    await write({ ...finish, expected: expected.slice(0, 1) }).expect(409)
    await write({ ...finish, previous: null }).expect(409)
    await Promise.all([write(finish).expect(200), write(finish).expect(200)])
    await write(pause).expect(409)
    expect((await db.coinBatch.findFirstOrThrow({ where: { id } })).selection).toBeNull()
    const retry = () => write({ ...finish, files: [{ id: extra, role: 'back' }] }).expect(409)
    await checkCleanup(ctx, owner.id, extra, retry)
    await retry()
    await upload(extra).expect(409)
    const path = '/photos/' + photo + '/'
    for (const variant of ['original', 'small', 'medium'])
      await read(guest, path + variant).expect(403)
    for (const variant of ['small', 'medium']) await read(owner, path + variant).expect(200)
    expect((await read(owner, path + 'original').expect(200)).body).toEqual(png)
    await write({ ...place, name: 'Renamed' }).expect(200)
    const historic = await http
      .post('/numismatics/gallery')
      .auth(owner.token, { type: 'bearer' })
      .send({
        view: 'initial',
        search: 'tray',
        order: 'recent',
        place: placeId,
        initialPath: ['Tray'],
      })
      .expect(200)
    expect(historic.body.total).toBe(1)
    const move = { action: 'move', id, version: 1, placeId: null, position: '' }
    const results = await Promise.all([write(move), write(move)])
    expect(results.map((r) => r.status).sort()).toEqual([200, 409])
    expect((await read()).body).not.toHaveProperty('coins')
    await read(guest, '/coins/' + id).expect(403)
    await read(guest, '/photos/' + photo).expect(403)
    expect((await read(owner, '/photos/' + photo).expect(200)).body.preview).toBe(true)
    const coin = (await read(owner, '/coins/' + id).expect(200)).body
    expect(coin.photos).toHaveLength(1)
    expect(coin.placements.find((p: { original: boolean }) => p.original)).toMatchObject({
      path: ['Tray'],
      position: '3',
      until: null,
    })
    const second = randomUUID(),
      other = randomUUID()
    await http
      .put('/numismatics/uploads/' + second + '/' + other)
      .query({ kind: 'new', placeId })
      .auth(owner.token, { type: 'bearer' })
      .attach('file', png, 'another.png')
      .expect(200)
    await write({
      ...finish,
      expected: undefined,
      previous: null,
      id: second,
      command: randomUUID(),
      details: {
        title: 'Maya',
        metal: 'Copper',
        weight: '5.67',
        diameter: '24.26',
        edgeType: 'Reeded',
        mint: 'Example',
        mintMark: 'D',
        series: 'American Women',
        description: 'Poet and bird',
        country: 'USA',
        year: '2022',
        denomination: 'Quarter',
        note: '',
        condition: '',
        source: '',
        contributor: '',
      },
      original: false,
      files: [{ id: other, role: 'front' }],
    }).expect(200)
    const refresh = (search: string) =>
      http
        .post('/numismatics/gallery')
        .auth(owner.token, { type: 'bearer' })
        .send({ id, view: 'current', search, order: 'recent', place: 'all' })
        .expect(200)
    expect((await refresh('')).body).toMatchObject({ total: 2, data: [{ id }] })
    expect((await refresh('Maya')).body).toMatchObject({ total: 1, data: [] })
    const savedCoin = (await read(owner, '/coins/' + second).expect(200)).body
    expect(savedCoin).toMatchObject({
      metal: 'Copper',
      weight: '5.67',
      diameter: '24.26',
      edgeType: 'Reeded',
      mint: 'Example',
      mintMark: 'D',
      series: 'American Women',
      description: 'Poet and bird',
    })
    await write({
      action: 'edit',
      id: second,
      version: savedCoin.version,
      title: 'Maya',
      note: '',
      condition: '',
      source: '',
      contributor: '',
      mintMark: 'ММД',
      series: 'American Women',
    }).expect(200)
    expect((await read(owner, '/coins/' + second).expect(200)).body).toMatchObject({
      title: 'Maya',
      mint: 'Example',
      mintMark: 'ММД',
      series: 'American Women',
    })
    const filtered = await http
      .post('/numismatics/gallery')
      .auth(owner.token, { type: 'bearer' })
      .send({
        view: 'current',
        place: 'all',
        order: 'recent',
        search: 'Maya copper poet American Women ммд',
        country: ['USA', 'Japan'],
        year: ['2022', '2023'],
        denomination: ['Quarter', 'Penny'],
        locations: [{ placeId }, { placeId: null }],
        origins: ['later', 'unknown'],
      })
      .expect(200)
    expect(filtered.body).toMatchObject({ total: 1, data: [{ id: second }] })
    const open = await db.coinPlacement.findMany({ where: { placeId, position: '3', until: null } })
    expect(open.map((p) => [p.original, p.coinId])).toEqual(
      expect.arrayContaining([
        [true, id],
        [false, second],
      ])
    )
    await write({
      ...move,
      action: 'correct',
      version: 2,
      original: true,
      reason: 'Late find',
    }).expect(200)
    expect(await db.coinCorrection.count()).toBe(1)
    const overview = randomUUID()
    const frame = randomUUID()
    await http
      .put('/numismatics/uploads/' + overview + '/' + frame)
      .query({ kind: 'place', placeId })
      .auth(owner.token, { type: 'bearer' })
      .attach('file', png, 'overview.png')
      .expect(200)
    await write({
      ...finish,
      expected: undefined,
      previous: null,
      id: overview,
      command: randomUUID(),
      original: null,
      position: '',
      files: [{ id: frame, role: 'detail' }],
    }).expect(200)
    await read(guest, '/filters').expect(403)
    expect((await read(owner, '/filters').expect(200)).body).toMatchObject({
      country: ['USA'],
      year: ['2022'],
      denomination: ['Quarter'],
    })
    const extraBatch = randomUUID(),
      side = randomUUID()
    await http
      .put('/numismatics/uploads/' + extraBatch + '/' + side)
      .query({ kind: 'append', coinId: second })
      .auth(owner.token, { type: 'bearer' })
      .attach('file', png, 'back.png')
      .expect(200)
    await write({
      ...finish,
      expected: undefined,
      previous: null,
      id: extraBatch,
      command: randomUUID(),
      files: [{ id: side, role: 'back' }],
    }).expect(200)
    await restoreCoins(ctx, owner.id, guest.id, organizationId)
    await write({ action: 'discard', id, expected, previous: null }).expect(409)
    await checkPages(ctx, owner.id, owner.token, guest.token, placeId)
    await checkDelay(ctx, owner.token, id, png)
    const draftId = randomUUID(),
      file = randomUUID()
    const send = (key: string) =>
      http
        .put('/numismatics/uploads/' + draftId + '/' + key)
        .query({ kind: 'new' })
        .auth(owner.token, { type: 'bearer' })
        .attach('file', png, 'draft.png')
    await send(file).expect(200)
    const discard = {
      action: 'discard',
      id: draftId,
      expected: [{ id: file, state: 'ready' }],
      previous: null,
    }
    await write(discard, guest).expect(403)
    const [saved, removed] = await Promise.all([
      write({
        ...finish,
        expected: undefined,
        previous: null,
        id: draftId,
        command: randomUUID(),
        files: [{ id: file, role: 'front' }],
      }),
      write(discard),
    ])
    expect([saved.status, removed.status].sort()).toEqual([200, 409])
    await send(randomUUID()).expect(409)
    expect((await read()).body.drafts).toEqual([])
    await read(owner, '/photos/' + file + '/original').expect(saved.status === 200 ? 200 : 404)
    await read(owner, '/photos/' + photo + '/original').expect(200)
    await expect(db.coinPlace.deleteMany()).rejects.toMatchObject({ code: 'P2003' })
    await expect(db.user.delete({ where: { id: owner.id } })).rejects.toMatchObject({
      code: 'P2003',
    })
    await db.memberRole.deleteMany({
      where: { memberId, roleId: portalRoleId(organizationId, 'owner') },
    })
    await read(owner, path + 'original').expect(403)
  }, 60000)
})
