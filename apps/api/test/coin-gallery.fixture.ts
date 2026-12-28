import { randomUUID } from 'node:crypto'

import request from 'supertest'

import { type CoinPage, coinPageSchema } from '@amcore/shared'

import type { E2ETestContext } from './helpers'

export async function checkPages(
  ctx: E2ETestContext,
  ownerId: string,
  token: string,
  guest: string,
  placeId: string
): Promise<void> {
  const http = request(ctx.app.getHttpServer())
  const post = (params: object, auth = token): request.Test =>
    http
      .post('/numismatics/gallery')
      .auth(auth, { type: 'bearer' })
      .send({ view: 'current', place: 'all', search: '', order: 'recent', ...params })
  await post({}, guest).expect(403)
  await post({ cursor: 'bad' }).expect(400)
  const page = async (params: object): Promise<CoinPage> =>
    coinPageSchema.parse((await post(params).expect(200)).body)
  expect((await page({ place: placeId })).total).toBe(1)
  expect((await page({ place: null })).total).toBe(1)
  expect((await page({ view: 'initial' })).total).toBe(1)
  expect((await page({ search: '2' })).data[0]?.cover).toBeTruthy()
  const filtered = await page({
    view: 'later',
    country: 'USA',
    year: '2022',
    denomination: 'Quarter',
    search: 'Maya 2022',
  })
  expect(filtered.total).toBe(1)
  expect(filtered.data[0]).toMatchObject({
    number: 2,
    front: { role: 'front' },
    back: { role: 'back' },
  })
  expect((await page({ year: '1900' })).total).toBe(0)
  const rows = Array.from({ length: 67 }, (_, i) => ({
    ownerId,
    id: randomUUID(),
    number: 100 + i,
    title: 'Sample',
    createdAt: new Date('2025-01-01T00:00:00Z'),
    condition: '',
    source: '',
    contributor: '',
    note: i === 36 ? 'Unique %_' : '',
  }))
  await ctx.prisma.coin.createMany({ data: rows })
  expect((await page({ search: '%_' })).data.map((c) => c.number)).toEqual([136])
  for (const search of ['№136', '№ 136', 'Монета № 136', 'No. 136', 'Coin no. 136']) {
    expect((await page({ search })).data.map((coin) => coin.number)).toEqual([136])
  }
  expect((await page({ search: 'unique' })).total).toBe(1)
  const expected = rows.map((c) => c.id).sort()
  for (const order of ['oldest', 'recent']) {
    const first = await page({ search: 'sample', order })
    const second = await page({ order, search: 'sample', cursor: first.nextCursor })
    const last = await page({ order, search: 'sample', cursor: second.nextCursor })
    expect(first.total).toBe(67)
    expect([first.data.length, second.data.length, last.data.length]).toEqual([30, 30, 7])
    expect(last.nextCursor).toBeNull()
    expect([...first.data, ...second.data, ...last.data].map((c) => c.id)).toEqual(
      order === 'oldest' ? expected : [...expected].reverse()
    )
  }
}
