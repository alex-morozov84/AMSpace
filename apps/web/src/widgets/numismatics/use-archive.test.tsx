import type { ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'

import { apiClient } from '@/shared/api'
import { currentUserKey, personalKey } from '@/shared/api/query-session'

import { useArchive } from './use-archive'

const owner = { userId: 'owner', contextSession: 'first' }
const batch = 'a81c8301-a463-46e6-927f-f446971e3db0'
const id = '50cb2153-0165-87fa-aa5c-dbf3d960e860'
const blank = { exists: true, places: [], drafts: [] }
const draft = { id: batch, kind: 'place', placeId: batch, coinId: null, photos: [] }
const photo = { id, state: 'ready', role: null, preview: false, createdAt: '2026-12-27' }
const file = new File(['fixture'], 'test.png', { type: 'image/png' })
afterEach(() => vi.restoreAllMocks())

async function setup() {
  const client = new QueryClient()
  client.setQueryData(currentUserKey, {
    user: { id: owner.userId },
    contextSession: owner.contextSession,
  })
  const get = vi.spyOn(apiClient, 'get').mockResolvedValue({ ...blank, drafts: [draft] })
  const { result } = renderHook(() => useArchive(owner), {
    reactStrictMode: true,
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  })
  await waitFor(() => expect(result.current.query.data?.drafts).toHaveLength(1))
  return { client, get, result }
}
it('dispatches only one archive request on a Strict Mode mount', async () => {
  const { get } = await setup()
  expect(get).toHaveBeenCalledTimes(1)
})
it('refuses the result of a camera opened under a previous session', async () => {
  const { client, result } = await setup()
  const upload = vi.spyOn(apiClient, 'putForm')
  const capture = result.current
  client.setQueryData(currentUserKey, { user: { id: 'guest' }, contextSession: 'replacement' })
  expect(capture.current()).toBe(false)
  expect(await capture.upload({ ...draft, kind: 'place' }, id, file)).toBe(false)
  expect(upload).not.toHaveBeenCalled()
})
it('recovers a lost upload and a lost finish response without sending either twice', async () => {
  const { get, result } = await setup()
  const upload = vi.spyOn(apiClient, 'putForm').mockRejectedValue(new Error('lost'))
  get.mockResolvedValueOnce({ ...blank, drafts: [{ ...draft, photos: [photo] }] })
  await act(async () => {
    expect(await result.current.upload({ ...draft, kind: 'place' }, id, file)).toBe(true)
  })
  expect(upload).toHaveBeenCalledTimes(1)
  const finish = vi.spyOn(apiClient, 'put').mockRejectedValue(new Error('lost'))
  const saved = {
    ...blank,
    places: [
      {
        id: batch,
        name: 'Place',
        kind: 'tray',
        parentId: null,
        photos: [{ ...photo, state: 'attached', role: 'front' }],
      },
    ],
  }
  get.mockResolvedValueOnce(saved)
  await act(async () => {
    expect(
      await result.current.change({
        action: 'finish',
        id: batch,
        command: crypto.randomUUID(),
        files: [{ id, role: 'front' }],
        original: null,
        position: '',
      })
    ).toEqual(saved)
  })
  expect(finish).toHaveBeenCalledTimes(1)
})
it('does not publish an old response into the replacement session', async () => {
  const { client, result } = await setup()
  const pending = Promise.withResolvers<typeof blank>()
  vi.spyOn(apiClient, 'put').mockReturnValue(pending.promise)
  const guest = { userId: 'guest', contextSession: 'second' }
  await act(async () => {
    const task = result.current.change({ action: 'create' })
    client.setQueryData(currentUserKey, {
      user: { id: guest.userId },
      contextSession: guest.contextSession,
    })
    pending.resolve(blank)
    expect(await task).toBeUndefined()
  })
  expect(client.getQueryData([...personalKey(guest), 'coins'])).toBeUndefined()
  expect(result.current.query.data?.drafts).toHaveLength(1)
})

it('invalidates filter choices only in the session that edited the coin', async () => {
  const { client, result } = await setup()
  const key = [...personalKey(owner), 'coin-filters']
  const other = [...personalKey({ ...owner, contextSession: 'other' }), 'coin-filters']
  for (const k of [key, other]) client.setQueryData(k, { country: ['A'] })
  vi.spyOn(apiClient, 'put').mockResolvedValue(blank)
  await act(async () => {
    await result.current.change({
      action: 'edit',
      id,
      version: 1,
      country: 'B',
      title: '',
      condition: '',
      source: '',
      note: '',
      contributor: '',
    })
  })
  expect(client.getQueryState(key)?.isInvalidated).toBe(true)
  expect(client.getQueryState(other)?.isInvalidated).toBe(false)
})
