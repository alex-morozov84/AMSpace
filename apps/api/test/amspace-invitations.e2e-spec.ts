import request from 'supertest'

import {
  DEFAULT_LOCALE,
  localePathPrefix,
  type OAuthTokens,
  type OAuthUserProfile,
  SERVED_LOCALES,
} from '@amcore/shared'

import { OAuthProviderFactory } from '../src/core/auth/oauth/providers/oauth-provider.factory'
import type { OAuthProvider } from '../src/core/auth/oauth/providers/oauth-provider.interface'
import { EmailService } from '../src/infrastructure/email/email.service'
import { QueueName } from '../src/infrastructure/queue/constants/queues.constant'
import { QueueService } from '../src/infrastructure/queue/queue.service'

import { observeDirectEmails, queuedTemplate, waitForEmailCondition } from './email-secrets.helpers'
import {
  cleanDatabase,
  cleanOrgData,
  type E2ETestContext,
  seedSystemRoles,
  setupE2ETest,
  teardownE2ETest,
} from './helpers'
import { prepareInvitedSignup } from './invited-signup.fixture.js'

let context: E2ETestContext
beforeAll(async () => {
  context = await setupE2ETest()
  await seedSystemRoles(context.prisma)
}, 120000)
afterAll(async () => {
  if (context) await teardownE2ETest(context)
}, 120000)
beforeEach(async () => {
  await cleanOrgData(context.prisma)
  await cleanDatabase(context.prisma, context.cache, context.throttlerStorage)
})

it('invited signup sends verification directly and queues only non-secret welcome content', async () => {
  const { app, prisma } = context
  const queue = app.get(QueueService).getQueue(QueueName.EMAIL)!
  const direct = observeDirectEmails(app.get(EmailService))
  await queue.pause()
  try {
    await queue.drain(true)
    const email = 'invited-mail@example.test'
    const allEmailJobs = () => queue.getJobs()
    const invitation = await prepareInvitedSignup(prisma, email)
    await direct.operation(
      'email-verification',
      email,
      async () =>
        await request(app.getHttpServer())
          .post('/auth/invites/register')
          .set(invitation)
          .send({ password: 'StrongP@ss123' })
          .expect(201)
    )
    await waitForEmailCondition(
      async () =>
        (await allEmailJobs()).some(
          (job) => queuedTemplate(job.data) === 'welcome' && job.data.payload.to === email
        ),
      'welcome enqueue'
    )
    const jobs = await allEmailJobs()
    expect(jobs.some((j) => queuedTemplate(j.data) === 'welcome')).toBe(true)
    expect(jobs.some((j) => queuedTemplate(j.data) === 'email-verification')).toBe(false)
    for (const job of jobs)
      expect(JSON.stringify(job.data)).not.toMatch(/token=|resetUrl|verificationUrl|acceptUrl/)
  } finally {
    direct.restore()
    await queue.resume()
  }
})
function createMockProvider(profile?: Partial<OAuthUserProfile>): OAuthProvider {
  const defaultProfile: OAuthUserProfile = {
    providerId: 'oauth-uid-123',
    provider: 'google',
    email: 'oauth-user@example.com',
    emailVerified: true,
    displayName: 'OAuth User',
    avatarSourceUrl: null,
    ...profile,
  }

  return {
    name: 'google',
    getAuthorizationURL: async (state: string): Promise<URL> =>
      new URL(`https://mock-oauth.example.com/authorize?state=${state}`),
    exchangeCode: async (): Promise<OAuthTokens> => ({ accessToken: 'mock-access-token' }),
    getUserProfile: async (): Promise<OAuthUserProfile> => defaultProfile,
  }
}

const APPLE_USER_FIELD = JSON.stringify({
  name: { firstName: 'Jane', lastName: 'Appleseed' },
  email: 'apple-user@example.com',
})

// Real Apple carries no name in userinfo (displayName: null) — the name
// arrives only in the first-login `user` form field.
function registerAppleProvider(providerFactory: OAuthProviderFactory) {
  const provider: OAuthProvider = {
    name: 'apple',
    getAuthorizationURL: async (state: string): Promise<URL> =>
      new URL(`https://appleid.apple.com/auth/authorize?state=${state}`),
    exchangeCode: async (): Promise<OAuthTokens> => ({ accessToken: 'apple-access-token' }),
    getUserProfile: async (): Promise<OAuthUserProfile> => ({
      providerId: 'apple-uid-789',
      provider: 'apple',
      email: 'apple-user@example.com',
      emailVerified: true,
      displayName: null,
      avatarSourceUrl: null,
    }),
  }
  ;(providerFactory as unknown as { providers: Map<string, OAuthProvider> }).providers.set(
    'apple',
    provider
  )
}

const invitedLocale = SERVED_LOCALES.find((locale) => locale !== DEFAULT_LOCALE) ?? DEFAULT_LOCALE
async function startInvitedOAuth(provider: 'google' | 'apple', email: string) {
  const { app, prisma } = context
  const factory = app.get(OAuthProviderFactory)
  if (provider === 'apple') registerAppleProvider(factory)
  else
    (factory as unknown as { providers: Map<string, OAuthProvider> }).providers.set(
      'google',
      createMockProvider()
    )
  const invitation = await prepareInvitedSignup(prisma, email)
  const authorize = await request(app.getHttpServer())
    .get(`/auth/oauth/${provider}`)
    .set(invitation)
    .set('Accept-Language', invitedLocale)
    .expect(302)
  const state = new URL(authorize.headers.location!).searchParams.get('state')
  const cookieName = provider === 'apple' ? 'oauth_state_apple=' : 'oauth_state='
  const cookies = authorize.headers['set-cookie'] as unknown as string[]
  const cookie = cookies.find((value) => value.startsWith(cookieName))?.split(';')[0]
  if (!state || !cookie) throw new Error('OAuth authorization omitted browser state')
  return { state, cookie }
}

it('creates an invited Google account through the callback and stores the requested locale', async () => {
  const email = 'oauth-user@example.com'
  const { state, cookie } = await startInvitedOAuth('google', email)
  const { app, prisma } = context
  const callback = await request(app.getHttpServer())
    .get('/auth/oauth/google/callback')
    .query({ code: 'auth-code', state })
    .set('Cookie', cookie)
    .expect(302)
  expect(new URL(callback.headers.location!).pathname).toBe(
    `${localePathPrefix(invitedLocale)}/auth/callback`
  )
  const user = await prisma.user.findUniqueOrThrow({ where: { emailCanonical: email } })
  expect(user).toMatchObject({ locale: invitedLocale, emailVerified: true })
  expect(await prisma.orgMember.count({ where: { userId: user.id } })).toBe(0)
})

it.each([true, false])(
  'creates an invited Apple account with first-login name supplied=%s',
  async (named) => {
    const email = 'apple-user@example.com'
    const { state, cookie } = await startInvitedOAuth('apple', email)
    const { app, prisma } = context
    const callback = await request(app.getHttpServer())
      .post('/auth/oauth/apple/callback')
      .set('Cookie', cookie)
      .type('form')
      .send({ code: 'auth-code', state, ...(named ? { user: APPLE_USER_FIELD } : {}) })
      .expect(302)
    expect(new URL(callback.headers.location!).pathname).toBe(
      `${localePathPrefix(invitedLocale)}/auth/callback`
    )
    const user = await prisma.user.findUniqueOrThrow({ where: { emailCanonical: email } })
    expect(user).toMatchObject({ locale: invitedLocale, name: named ? 'Jane Appleseed' : null })
    expect(await prisma.orgMember.count({ where: { userId: user.id } })).toBe(0)
  }
)
