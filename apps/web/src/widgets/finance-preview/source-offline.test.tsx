import type { ReactNode } from 'react'
import { FINANCE_SOURCE_CONFLICT } from '@amcore/shared'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'

import { ApiRequestError } from '@/shared/api'
import { currentUserKey } from '@/shared/api/query-session'
import { financeOfflineRequest } from '@/shared/lib/finance-offline/client'

import { saveOperation } from './journal-api'
import { useFinanceOffline } from './offline-operations'

vi.mock('@/shared/lib/finance-offline/client', () => ({
  financeOfflineRequest: vi.fn(),
  offlineSessionTag: async () => 'tag',
}))
vi.mock('./journal-api', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  saveOperation: vi.fn(),
}))
afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetAllMocks()
})

it('pauses only a rejected source and preserves the operation and file identifiers on correction', async () => {
  vi.stubGlobal('navigator', { onLine: true, serviceWorker: { ready: Promise.resolve() } })
  vi.stubGlobal('indexedDB', {})
  const owner = { userId: 'owner', contextSession: 'session' }
  const client = new QueryClient()
  client.setQueryData(currentUserKey, {
    user: { id: owner.userId },
    contextSession: owner.contextSession,
  })
  const queued = {
    id: 'one',
    source: { name: 'Old' },
    files: [{ id: 'file', file: new File(['test'], 'file.txt') }],
  }
  const request = vi.mocked(financeOfflineRequest)
  let rows: unknown[] = [queued, { id: 'two', files: [] }]
  request.mockImplementation(async (command, args) => {
    if (command === 'list') return rows
    if (
      command === 'replace' &&
      'operation' in args &&
      'ownerId' in args &&
      args.ownerId === owner.userId
    ) {
      const operation = args.operation
      if (operation && typeof operation === 'object' && 'id' in operation && operation.id === 'one')
        rows = [operation]
    }
  })
  const save = vi.mocked(saveOperation)
  save.mockRejectedValueOnce(
    new ApiRequestError(409, {
      statusCode: 409,
      message: 'conflict',
      errorCode: FINANCE_SOURCE_CONFLICT,
      path: '/finance/operations',
      timestamp: new Date().toISOString(),
      method: 'POST',
    })
  )
  const { result } = renderHook(() => useFinanceOffline(owner), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  })
  await waitFor(() => expect(result.current.conflict?.id).toBe('one'))
  expect(save).toHaveBeenCalledTimes(2)
  expect(request).toHaveBeenCalledWith('remove', { ownerId: owner.userId, id: 'two' })
  const lists = () => request.mock.calls.filter(([command]) => command === 'list').length
  act(() => result.current.retry())
  await waitFor(() => expect(lists()).toBe(2))
  expect(save).toHaveBeenCalledTimes(2)
  save.mockRejectedValueOnce(new Error('offline'))
  await act(async () => result.current.resolve('one', undefined))
  await waitFor(() => expect(result.current.failed).toBe(true))
  expect(rows).toEqual([{ ...queued, source: undefined, sourceConflict: false }])
  expect(save).toHaveBeenLastCalledWith(
    owner,
    expect.objectContaining({ id: 'one', source: undefined }),
    false
  )
})
