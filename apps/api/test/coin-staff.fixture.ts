import { randomUUID } from 'node:crypto'

import request from 'supertest'

import { BROWSER_AUTH_HEADERS as headers } from '@amcore/shared'

import { mfaCredential } from '../src/core/auth/mfa/mfa-secrets.js'

import type { E2ETestContext } from './helpers'
export const transportKey = '<fake-coin-browser-transport-key-at-least-32>'
export async function staffBrowser(
  context: E2ETestContext,
  email: string,
  password: string
): Promise<{ proof: Record<string, string>; accessToken: string }> {
  const key = transportKey
  const http = (): ReturnType<typeof request> => request(context.app.getHttpServer())
  const transport = { [headers.key]: key, [headers.audience]: 'staff' }
  const boot = await http()
    .post('/auth/browser-publications/bootstrap')
    .set(transport)
    .send({})
    .expect(200)
  const proof = {
    ...transport,
    [headers.binding]: boot.body.binding,
    [headers.contextId]: boot.body.view.contextId,
    [headers.generation]: String(boot.body.view.generation),
  }
  const login = await http().post('/auth/login').set(proof).send({ email, password }).expect(202)
  proof[headers.generation] = String(login.body.browser.generation)
  const command = { purpose: 'login', operationId: randomUUID(), vaultBinding: mfaCredential() }
  const pending = (path: string): request.Test =>
    http()
      .post('/auth/mfa/' + path)
      .set(proof)
      .set('x-mfa-continuation', login.body.continuation)

  const { body } = await pending('complete').send(command).expect(200)
  const { accessToken, publication } = body
  await pending('publication/acknowledge')
    .send({ ...command, accessToken, receipt: publication.receipt })
    .expect(200)
  return { proof, accessToken }
}
export async function checkStaffArchive(
  context: E2ETestContext,
  photo: string,
  email: string,
  password: string
): Promise<void> {
  const { proof, accessToken } = await staffBrowser(context, email, password)
  const http = (): ReturnType<typeof request> => request(context.app.getHttpServer())
  const get = (path: string): request.Test =>
    http().get(path).set(proof).auth(accessToken, { type: 'bearer' })
  await get('/auth/me').expect(200)
  await get('/numismatics').expect(403)
  await get('/numismatics/photos/' + photo + '/small').expect(403)
}
