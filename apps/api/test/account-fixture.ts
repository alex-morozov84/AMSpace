import type { INestApplication } from '@nestjs/common'
import * as argon2 from 'argon2'
import request, { type Response } from 'supertest'

import { DEFAULT_LOCALE, type RegisterInput } from '@amcore/shared'

import { SessionService } from '../src/core/auth/session.service.js'
import { TokenService } from '../src/core/auth/token.service.js'
import type { Session, User } from '../src/generated/prisma/client.js'
import { PrismaService } from '../src/prisma/index.js'

export async function prepareAccount(
  app: INestApplication,
  { email, password, name, locale = DEFAULT_LOCALE }: RegisterInput
): Promise<User> {
  return app.get(PrismaService).user.create({
    data: {
      email,
      emailCanonical: email.toLowerCase(),
      passwordHash: await argon2.hash(password),
      name,
      locale,
    },
  })
}

export async function signInFixtureAccount(
  app: INestApplication,
  input: RegisterInput,
  agent: ReturnType<typeof request> = request(app.getHttpServer())
): Promise<Response> {
  await prepareAccount(app, input)
  return agent
    .post('/auth/login')
    .send({ email: input.email, password: input.password })
    .expect(200)
}

/** Set up the pre-publication session format used by older direct clients. */
export async function prepareLegacySession(
  app: INestApplication,
  input: RegisterInput
): Promise<{ user: User; session: Session; accessToken: string; refreshToken: string }> {
  const user = await prepareAccount(app, input)
  const { session, refreshToken } = await app.get(SessionService).createSession({ userId: user.id })
  const accessToken = app.get(TokenService).generateAccessToken({
    sub: user.id,
    email: user.email,
    systemRole: user.systemRole,
    sid: session.id,
  })
  return { user, session, accessToken, refreshToken }
}
