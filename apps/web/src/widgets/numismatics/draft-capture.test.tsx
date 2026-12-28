import type { ComponentProps, ReactNode } from 'react'
import type { CoinArchiveView, CoinImage } from '@amcore/shared'
import { QueryClient, useQuery } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { expect, it, vi } from 'vitest'

import { DraftCapture } from './draft-capture'
import { blank } from './fields'

vi.mock('next-intl', () => ({
  useTranslations: () => (key: string) => key,
  useLocale: () => 'en',
}))
vi.mock('@/shared/ui/api-error-alert', () => ({
  ApiErrorAlert: () => <p role="alert">Could not read the coin</p>,
}))
vi.mock('./modal', () => ({
  Modal: ({ children }: { children: ReactNode }) => <section>{children}</section>,
  Confirmation: () => null,
  Leave: () => null,
  Problem: () => null,
}))
vi.mock('./intake', () => ({ Intake: () => null }))
vi.mock('./photos', () => ({ Photos: () => null }))
vi.mock('./controls', () => ({
  Choice: ({
    label,
    value,
    options,
    change,
  }: {
    label: string
    value: string
    options: [string, string][]
    change: (value: string) => void
  }) => (
    <select aria-label={label} value={value} onChange={(event) => change(event.target.value)}>
      {options.map(([key, text]) => (
        <option key={key} value={key}>
          {text}
        </option>
      ))}
    </select>
  ),
  PlaceChoice: () => null,
}))

type Props = ComponentProps<typeof DraftCapture>
const createdAt = '2026-01-01T00:00:00.000Z'
const ready: CoinImage[] = Array.from({ length: 2 }, () => ({
  id: crypto.randomUUID(),
  createdAt,
  role: null,
  state: 'ready',
  preview: false,
}))

it('preserves both manually assigned sides when refetching the coin for an append draft fails', async () => {
  const change = vi.fn().mockResolvedValue(undefined)
  const id = crypto.randomUUID()
  const draft: Props['draft'] = {
    id: crypto.randomUUID(),
    kind: 'append',
    coinId: id,
    placeId: null,
    photos: ready,
  }
  const client = new QueryClient()
  const detail: Props['detail'] = {
    data: {
      ...blank,
      id,
      version: 1,
      original: null,
      createdAt,
      number: 5,
      photos: [{ ...ready[0], id: crypto.randomUUID(), role: 'front', state: 'attached' }],
      placements: [],
      corrections: [],
    },
    isSuccess: true,
    isError: false,
    isPaused: false,
    isFetching: false,
    error: null,
    errorUpdatedAt: 0,
    refetch: vi.fn(),
  }
  function Fixture({ read }: { read: Props['detail'] }) {
    const query = useQuery<CoinArchiveView>(
      {
        queryKey: ['archive'],
        queryFn: async () => ({ exists: true, places: [], drafts: [draft] }),
        enabled: false,
      },
      client
    )
    const api: Props['api'] = {
      owner: { userId: 'owner', contextSession: 'test' },
      query,
      change,
      upload: vi.fn(),
      clear: vi.fn(),
      error: undefined,
      busy: false,
      current: () => true,
    }
    return (
      <DraftCapture
        draft={draft}
        api={api}
        detail={read}
        places={[]}
        back={vi.fn()}
        done={vi.fn()}
      />
    )
  }
  const view = (read: Props['detail']) => <Fixture read={read} />
  const { rerender } = render(
    view({ ...detail, data: undefined, isSuccess: false, isFetching: true })
  )
  expect(screen.queryByRole('button', { name: 'savePhotos' })).toBeNull()

  rerender(view(detail))
  const roles = screen.getAllByRole('combobox', { name: 'role' })
  fireEvent.change(roles[0], { target: { value: 'edge' } })
  fireEvent.change(roles[1], { target: { value: 'back' } })

  rerender(view({ ...detail, isFetching: true }))
  expect(screen.getByRole('button', { name: 'savePhotos' })).toBeDisabled()
  expect(screen.getByRole('button', { name: 'pause' })).toBeDisabled()

  rerender(view({ ...detail, isSuccess: false, isError: true, error: new Error('503') }))
  expect(screen.getAllByRole('combobox', { name: 'role' })).toEqual(roles)
  expect(roles[0]).toHaveValue('edge')
  expect(roles[1]).toHaveValue('back')
  expect(screen.getByRole('button', { name: 'savePhotos' })).toBeDisabled()
  expect(screen.getByRole('button', { name: 'pause' })).toBeDisabled()
  expect(change).not.toHaveBeenCalled()

  rerender(view(detail))
  const selection = [
    { id: ready[0].id, role: 'edge' },
    { id: ready[1].id, role: 'back' },
  ]
  fireEvent.click(screen.getByRole('button', { name: 'pause' }))
  await waitFor(() =>
    expect(change).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'pause',
        selection: expect.objectContaining({ choices: selection }),
      })
    )
  )
  fireEvent.click(screen.getByRole('button', { name: 'savePhotos' }))
  await waitFor(() =>
    expect(change).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'finish', files: selection })
    )
  )
})
