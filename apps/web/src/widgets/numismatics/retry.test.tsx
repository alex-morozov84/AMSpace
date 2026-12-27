import { act, fireEvent, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'

import { ApiRequestError } from '@/shared/api/http-client'

import { Retry } from './retry'

vi.mock('next-intl', () => ({ useTranslations: () => (key: string) => key }))

it('respects the original deadline across remount and retries only the failed page', () => {
  vi.useFakeTimers()
  try {
    const query = {
      error: new ApiRequestError(429, undefined, 60),
      errorUpdatedAt: Date.now(),
      isFetching: false,
      refetch: vi.fn(),
      fetchNextPage: vi.fn(),
      isFetchNextPageError: true,
    }
    const view = render(<Retry query={query} />)
    act(() => vi.advanceTimersByTime(31000))
    view.unmount()
    render(<Retry query={query} />)
    const button = screen.getByRole('button')
    act(() => vi.advanceTimersByTime(28999))
    fireEvent.click(button)
    expect(button).toBeDisabled()
    expect(query.fetchNextPage).not.toHaveBeenCalled()
    act(() => vi.advanceTimersByTime(1))
    fireEvent.click(button)
    expect(query.fetchNextPage).toHaveBeenCalledTimes(1)
    expect(query.refetch).not.toHaveBeenCalled()
  } finally {
    vi.useRealTimers()
  }
})
