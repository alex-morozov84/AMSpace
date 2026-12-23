import type { ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'

import { apiClient, ApiRequestError } from '@/shared/api'

import { financeKey } from './journal-api'
import { incomeReportDateRange } from './report-period'
import { useIncomeReport } from './use-income-report'

vi.mock('@/shared/api', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  apiClient: { get: vi.fn() },
}))

const owner = { userId: 'owner', contextSession: 'session' }
const anotherSession = { ...owner, contextSession: 'renewed' }
const exact = { after: '2025-12-31T21:00:00.000Z', through: '2026-06-15T15:00:00.000Z' }
const [group, another, category, operation, nextId] = [1, 2, 3, 4, 5].map(
  (value) => '7f023000-3147-4974-a203-' + String(value).padStart(12, '0')
) as [string, string, string, string, string]
const month = '2026-03'
const url = '/finance/operations/income-report'
const request = vi.mocked(apiClient.get)

const row = {
  id: operation,
  kind: 'income',
  amountMinor: 1300,
  occurredAt: '2026-03-12T10:00:00.000Z',
  currency: 'RUB',
  category: 'South',
  merchant: null,
  description: null,
  note: null,
  needsReview: false,
  receiptLinks: ['https://example.test/receipt'],
}
const cursor = { occurredAt: row.occurredAt, id: operation }

function report(path: string) {
  const scope = Object.fromEntries(new URLSearchParams(path.split('?')[1]))
  return {
    scope,
    group: null,
    categories: [],
    currency: 'RUB',
    monthCount: 1,
    months: [{ month, grossMinor: '1300', count: 1 }],
    totals: {
      grossMinor: '1300',
      directDeductionMinor: '0',
      groupDeductionMinor: '0',
      unallocatedDeductionMinor: '0',
      netMinor: '1300',
      averageGrossMinor: '1300',
      averageNetMinor: '1300',
    },
    allocation: null,
  }
}

function respond(path: string) {
  if (path.startsWith(url + '/operations?'))
    return path.includes('beforeId=')
      ? { items: [row, { ...row, id: nextId }], next: null }
      : { items: [row], next: cursor }
  return report(path)
}

function start() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return {
    client,
    ...renderHook(({ principal }) => useIncomeReport(principal, exact), {
      initialProps: { principal: owner },
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    }),
  }
}
beforeEach(() => {
  request.mockReset()
  request.mockImplementation(async (path) => respond(path) as never)
})

it('preserves exact period and account scope across detail, retry and explicit date changes', async () => {
  const { result, client } = start()
  await waitFor(() => expect(result.current.summary.isSuccess).toBe(true))
  expect(result.current.isDefault).toBe(true)
  act(() => result.current.setIncomeSelection({ [group]: { all: true, exceptions: [] } }))
  await waitFor(() => expect(result.current.report?.scope.groupIds).toBe(group))
  act(() =>
    result.current.setIncomeSelection({
      [group]: { all: false, exceptions: ['project:' + category] },
    })
  )
  await waitFor(() => expect(result.current.report?.scope.categoryIds).toBe(category))
  expect(result.current.isDefault).toBe(false)
  request.mockRejectedValueOnce(
    new ApiRequestError(503, {
      statusCode: 503,
      message: 'Unavailable',
      errorCode: 'SERVICE_UNAVAILABLE',
      path: url + '/operations',
      timestamp: new Date().toISOString(),
      method: 'GET',
    })
  )
  act(() => result.current.selectMonth(month))
  await waitFor(() => expect(result.current.operations.isError).toBe(true))
  expect(result.current.period).toEqual(exact)
  expect(result.current.month).toBe(month)
  expect(result.current.report?.scope.categoryIds).toBe(category)
  await act(async () => {
    await result.current.operations.refetch()
  })
  await waitFor(() => expect(result.current.rows.map(({ id }) => id)).toEqual([operation]))
  act(() => result.current.selectOperation(operation))
  expect(result.current.operation?.receiptLinks).toEqual(row.receiptLinks)
  request.mockRejectedValueOnce(new Error('Second page unavailable'))
  await act(async () => {
    await result.current.operations.fetchNextPage({ cancelRefetch: false })
  })
  await waitFor(() => expect(result.current.operations.isFetchNextPageError).toBe(true))
  expect(result.current.rows.map(({ id }) => id)).toEqual([operation])
  const firstCursorRequest = request.mock.lastCall?.[0]
  await act(async () => {
    await result.current.operations.fetchNextPage({ cancelRefetch: false })
  })
  expect(firstCursorRequest).toContain('beforeId=' + cursor.id)
  expect(request.mock.lastCall?.[0]).toBe(firstCursorRequest)
  await waitFor(() => expect(result.current.rows.map(({ id }) => id)).toEqual([operation, nextId]))
  const calls = request.mock.calls.length
  await act(async () => {
    await client.invalidateQueries({ queryKey: [...financeKey(owner), 'operations'] })
  })
  expect(request.mock.calls.slice(calls).filter(([path]) => path.startsWith(url))).toHaveLength(3)
  act(() => result.current.selectOperation())
  expect(result.current.month).toBe(month)
  const april = incomeReportDateRange({ from: '2026-04-01', to: '2026-04-30' })
  act(() => result.current.setPeriod(april))
  expect(result.current.month).toBeUndefined()
  expect(result.current.rows).toEqual([])
  await waitFor(() =>
    expect(result.current.report?.scope).toEqual({
      ...april,
      accountScope: 'reconciliation',
      categoryIds: category,
    })
  )
  act(() => result.current.setAccountScope('all'))
  expect(result.current.period).toEqual(april)
  expect(result.current.accountScope).toBe('all')
  await waitFor(() => expect(result.current.report?.scope.accountScope).toBe('all'))
  act(() => result.current.reset())
  expect(result.current.period).toEqual(exact)
  expect(result.current.isDefault).toBe(true)
})

it('never carries a project, month or late response into another group or session', async () => {
  const pending: { resolve: (value: never) => void; signal?: AbortSignal }[] = []
  request.mockImplementation(async (path, options) => {
    if (path.startsWith(url + '/operations?')) {
      return new Promise<never>((resolve) => {
        pending.push({ resolve, signal: options?.signal })
      })
    }
    return respond(path) as never
  })
  const { result, rerender } = start()
  await waitFor(() => expect(result.current.summary.isSuccess).toBe(true))
  act(() => result.current.setIncomeSelection({ [group]: { all: true, exceptions: [] } }))
  await waitFor(() => expect(result.current.report?.scope.groupIds).toBe(group))
  act(() =>
    result.current.setIncomeSelection({
      [group]: { all: false, exceptions: ['project:' + category] },
    })
  )
  await waitFor(() => expect(result.current.report?.scope.categoryIds).toBe(category))
  act(() => result.current.selectMonth(month))
  await waitFor(() => expect(pending).toHaveLength(1))
  act(() => result.current.setIncomeSelection({ [another]: { all: true, exceptions: [] } }))
  expect(pending[0]?.signal?.aborted).toBe(true)
  expect(result.current.incomeSelection).toEqual({ [another]: { all: true, exceptions: [] } })
  expect(result.current.month).toBeUndefined()
  await waitFor(() => expect(result.current.report?.scope.groupIds).toBe(another))

  act(() => result.current.selectMonth(month))
  await waitFor(() => expect(pending).toHaveLength(2))
  act(() => rerender({ principal: anotherSession }))
  expect(pending[1]?.signal?.aborted).toBe(true)
  await act(async () => {
    for (const { resolve } of pending) resolve({ items: [row], next: null } as never)
  })
  expect(result.current.incomeSelection).toEqual({})
  expect(result.current.report).toBeUndefined()
  expect(result.current.rows).toEqual([])
  await waitFor(() => expect(result.current.summary.isSuccess).toBe(true))
  act(() => result.current.setIncomeSelection({ [another]: { all: true, exceptions: [] } }))
  await waitFor(() => expect(result.current.report?.scope.groupIds).toBe(another))
  expect(request).toHaveBeenLastCalledWith(
    expect.stringContaining(another),
    expect.objectContaining({
      headers: { 'x-amcore-context-session': anotherSession.contextSession },
    })
  )
})
