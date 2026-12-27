import { randomUUID } from 'node:crypto'

import { jest } from '@jest/globals'
import request from 'supertest'

import { StorageService } from '../src/infrastructure/storage/index'

import type { E2ETestContext } from './helpers'
import { deferred } from './helpers/organization-members-race'

// Hold the actual storage promise until an unrelated edit has committed. No timer
// decides whether the gallery can progress while another image is being written.
export async function checkDelay(
  ctx: E2ETestContext,
  token: string,
  coin: string,
  png: Buffer
): Promise<void> {
  const http = request(ctx.app.getHttpServer())
  const storage = ctx.app.get(StorageService)
  const entered = deferred()
  const release = deferred()
  const original = storage.upload.bind(storage)
  const upload = jest.spyOn(storage, 'upload').mockImplementationOnce(async (input) => {
    entered.resolve()
    await release.promise
    await original(input)
    throw new Error('Failure after write')
  })
  const batch = randomUUID(),
    id = randomUUID()
  const send = (): request.Test =>
    http
      .put('/numismatics/uploads/' + batch + '/' + id)
      .query({ kind: 'new' })
      .auth(token, { type: 'bearer' })
      .attach('file', png, 'delayed.png')
  const failing = send().then((r) => r.status)
  try {
    await Promise.race([
      entered.promise,
      failing.then(() => {
        throw new Error('Upload did not reach storage')
      }),
    ])
    await http
      .post('/numismatics/gallery')
      .auth(token, { type: 'bearer' })
      .send({ order: 'recent', search: '', place: 'all', view: 'current' })
      .expect(200)
    const { body } = await http
      .get('/numismatics/coins/' + coin)
      .auth(token, { type: 'bearer' })
      .expect(200)
    await http
      .put('/numismatics')
      .auth(token, { type: 'bearer' })
      .send({
        action: 'edit',
        id: coin,
        version: body.version,
        title: 'Other',
        note: '',
        condition: '',
        source: '',
        contributor: '',
      })
      .expect(200)
  } finally {
    release.resolve()
    upload.mockRestore()
  }
  expect(await failing).toBe(500)
  const get = (): request.Test =>
    http.get('/numismatics').auth(token, { type: 'bearer' }).expect(200)
  expect((await get()).body.drafts[0].photos[0].state).toBe('pending')
  await send().expect(200)
  expect((await get()).body.drafts[0].photos).toHaveLength(1)
  await http
    .put('/numismatics')
    .auth(token, { type: 'bearer' })
    .send({
      action: 'discard',
      id: batch,
      previous: null,
      expected: [{ id: (await get()).body.drafts[0].photos[0].id, state: 'ready' }],
    })
    .expect(200)
  await send().expect(409)
}
