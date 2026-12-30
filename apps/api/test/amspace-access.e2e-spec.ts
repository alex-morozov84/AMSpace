import { jest } from '@jest/globals'
import request from 'supertest'

import { EnvService } from '../src/env/env.service.js'
import { EmailService } from '../src/infrastructure/email/email.service.js'

import { signInFixtureAccount } from './account-fixture'
import { type E2ETestContext, setupE2ETest, teardownE2ETest } from './helpers'
import { withOpenAction } from './open-action.fixture'

let context: E2ETestContext
beforeAll(async () => {
  context = await setupE2ETest()
}, 120000)
afterAll(async () => {
  await teardownE2ETest(context)
}, 120000)
afterEach(() => {
  jest.restoreAllMocks()
})

async function snapshot() {
  const db = context.prisma
  return Promise.all([
    db.user.count(),
    db.session.count(),
    db.authSessionFamily.count(),
    db.emailVerificationToken.count(),
    db.organization.count(),
    db.orgMember.count(),
    db.organizationCreationResult.count(),
  ])
}

async function withoutWrites(action: () => Promise<void>) {
  const before = await snapshot()
  const mail = context.app.get(EmailService)
  const direct = jest.spyOn(mail, 'sendDirectSecret')
  const queued = jest.spyOn(mail, 'queue')
  const send = jest.spyOn(mail, 'send')
  await action()
  expect(await snapshot()).toEqual(before)
  for (const spy of [direct, queued, send]) expect(spy).not.toHaveBeenCalled()
}

it('refuses public signup on the unmodified AMSpace build', async () => {
  await withoutWrites(async () => {
    const result = await request(context.app.getHttpServer())
      .post('/auth/register')
      .send({ email: 'closed@example.test', password: 'StrongP@ss123' })
      .expect(403)
    expect(result.body.errorCode).toBe('PUBLIC_SIGNUP_DISABLED')
  })
})

it('refuses organization creation for an authenticated ordinary user', async () => {
  const { body } = await signInFixtureAccount(context.app, {
    email: 'ordinary@example.test',
    password: 'StrongP@ss123',
  })
  const http = request(context.app.getHttpServer())
  await http.get('/auth/me').auth(body.accessToken, { type: 'bearer' }).expect(200)
  await withoutWrites(async () => {
    const result = await http
      .post('/organizations')
      .auth(body.accessToken, { type: 'bearer' })
      .send({ name: 'Unavailable shop' })
      .expect(403)
    expect(result.body.errorCode).toBe('ORGANIZATION_CREATION_DISABLED')
  })
})

it.each(['AUTH_PUBLIC_SIGNUP_ENABLED', 'ORG_SELF_SERVICE_CREATION_ENABLED'] as const)(
  'restores %s after a failed positive fixture',
  async (flag) => {
    const env = context.app.get(EnvService)
    expect(env.get(flag)).toBe(false)
    await expect(
      withOpenAction(context.app, flag, async () => {
        expect(env.get(flag)).toBe(true)
        throw new Error('controlled failure')
      })
    ).rejects.toThrow('controlled failure')
    expect(env.get(flag)).toBe(false)
  }
)
