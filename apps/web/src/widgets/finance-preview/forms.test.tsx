import type { ReactNode } from 'react'
import { NextIntlClientProvider } from 'next-intl'
import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import ru from '../../../messages/ru.json'

import { AccountsEditor, SnapshotEditor } from './balance-editor'
import { OperationEditor } from './editor'
import { TripsPanel } from './trips'

const t = ru.financePreview

function renderRussian(ui: ReactNode) {
  vi.spyOn(navigator, 'language', 'get').mockReturnValue('en-US')
  return render(
    <NextIntlClientProvider locale="ru" messages={ru} timeZone="UTC">
      {ui}
    </NextIntlClientProvider>
  )
}

afterEach(() => vi.restoreAllMocks())

describe('finance preview forms', () => {
  it.each(['1.234,56', '-100'])('keeps the rejected amount %s intact', async (value) => {
    const save = vi.fn()
    renderRussian(
      <OperationEditor
        state={{ kind: 'expense' }}
        accounts={[]}
        trips={[]}
        catalogs={{ expense: [], income: [], merchant: [] }}
        favorites={{ expense: [], income: [], merchant: [] }}
        toggleFavorite={vi.fn()}
        close={vi.fn()}
        remove={vi.fn()}
        save={save}
        createAttachment={vi.fn()}
        discardAttachment={vi.fn()}
      />
    )
    const amount = screen.getByRole('textbox', { name: t.amount })
    fireEvent.change(amount, { target: { value } })
    fireEvent.click(screen.getByRole('button', { name: t.save }))
    expect(await screen.findByText(t.invalidAmount)).toBeVisible()
    expect(amount).toHaveValue(value)
    expect(save).not.toHaveBeenCalled()

    fireEvent.change(amount, { target: { value: '12,34' } })
    fireEvent.click(screen.getByRole('button', { name: t.save }))
    await vi.waitFor(() =>
      expect(save).toHaveBeenCalledWith(expect.objectContaining({ amount: 1234 }))
    )
  })

  it.each([undefined, 'Новый комментарий'])(
    'preserves the original instant on save with comment %s',
    async (note) => {
      const save = vi.fn()
      const instant = '2026-12-01T10:00:37.456Z'
      renderRussian(
        <OperationEditor
          state={{
            kind: 'expense',
            operation: {
              id: 'existing',
              kind: 'expense',
              at: '2026-12-01T13:00',
              instant,
              amount: 1234,
              note: 'Исходный комментарий',
              files: [],
            },
          }}
          accounts={[]}
          trips={[]}
          catalogs={{ expense: [], income: [], merchant: [] }}
          favorites={{ expense: [], income: [], merchant: [] }}
          toggleFavorite={vi.fn()}
          close={vi.fn()}
          save={save}
        />
      )
      if (note) {
        fireEvent.click(screen.getByText(t.details))
        fireEvent.change(screen.getByRole('textbox', { name: t.note }), { target: { value: note } })
      }
      fireEvent.click(screen.getByRole('button', { name: t.save }))
      await vi.waitFor(() =>
        expect(save).toHaveBeenCalledWith(
          expect.objectContaining({
            instant,
            at: '2026-12-01T13:00',
            note: note ?? 'Исходный комментарий',
          })
        )
      )
    }
  )

  it('keeps the exact snapshot instant when another snapshot shares its minute', async () => {
    const save = vi.fn()
    const first = {
      id: 'first',
      at: '2026-12-01T13:00',
      instant: '2026-12-01T10:00:12.123Z',
      balances: { cash: 10000 },
    }
    const second = { ...first, id: 'second', instant: '2026-12-01T10:00:37.456Z' }
    renderRussian(
      <SnapshotEditor
        point={first}
        points={[first, second]}
        accounts={[{ id: 'cash', name: 'Cash' }]}
        close={vi.fn()}
        save={save}
      />
    )
    fireEvent.change(screen.getByRole('textbox', { name: t.note }), {
      target: { value: 'Новый комментарий' },
    })
    fireEvent.click(screen.getByRole('button', { name: t.save }))
    await vi.waitFor(() =>
      expect(save).toHaveBeenCalledWith({ ...first, note: 'Новый комментарий' })
    )
  })

  it('keeps the amount and attachment when switching a new expense to income', async () => {
    const save = vi.fn()
    const file = new File(['receipt'], 'receipt.pdf', { type: 'application/pdf' })
    renderRussian(
      <OperationEditor
        state={{ kind: 'expense', trip: 'trip' }}
        accounts={[]}
        trips={[]}
        catalogs={{ expense: [], income: [], merchant: [] }}
        favorites={{ expense: [], income: [], merchant: [] }}
        toggleFavorite={vi.fn()}
        close={vi.fn()}
        save={save}
        createAttachment={() => ({ name: file.name, file, url: 'blob:receipt' })}
      />
    )
    const amount = screen.getByRole('textbox', { name: t.amount })
    fireEvent.change(amount, { target: { value: '81,09' } })
    fireEvent.change(screen.getByLabelText(t.chooseFiles), { target: { files: [file] } })
    fireEvent.click(screen.getByRole('button', { name: t.income }))
    expect(amount).toHaveValue('81,09')
    fireEvent.click(screen.getByRole('button', { name: t.save }))
    await vi.waitFor(() =>
      expect(save).toHaveBeenCalledWith(
        expect.objectContaining({
          kind: 'income',
          amount: 8109,
          trip: undefined,
          files: [expect.objectContaining({ file })],
        })
      )
    )
  })

  it('counts stored files when adding photos to a server operation', () => {
    const file = new File(['image'], 'photo.jpg', { type: 'image/jpeg' })
    const createAttachment = vi.fn((selected: File) => ({
      file: selected,
      url: 'blob:photo',
      name: selected.name,
    }))
    renderRussian(
      <OperationEditor
        state={{ kind: 'expense' }}
        accounts={[]}
        trips={[]}
        catalogs={{ expense: [], income: [], merchant: [] }}
        favorites={{ expense: [], income: [], merchant: [] }}
        toggleFavorite={vi.fn()}
        close={vi.fn()}
        save={vi.fn()}
        serverFiles
        storedFileCount={4}
        createAttachment={createAttachment}
      />
    )
    const picker = screen.getByLabelText(t.chooseFiles)
    fireEvent.change(picker, { target: { files: [file, file] } })
    expect(screen.getByText(t.tooManyAttachments.replace('{count}', '5'))).toBeVisible()
    expect(createAttachment).not.toHaveBeenCalled()

    fireEvent.change(picker, { target: { files: [file] } })
    expect(createAttachment).toHaveBeenCalledOnce()
  })

  it('shows place chips only for the selected category', () => {
    const toggleFavorite = vi.fn()
    renderRussian(
      <OperationEditor
        state={{ kind: 'expense' }}
        accounts={[]}
        trips={[]}
        catalogs={{ expense: ['Продукты', 'Кафе'], income: [], merchant: ['Ozon', 'Кофейня'] }}
        favorites={{ expense: ['Продукты', 'Кафе'], income: [], merchant: [] }}
        categoryPlaces={
          new Map([
            ['продукты', { items: ['Ozon'], favorites: ['Ozon'] }],
            ['кафе', { items: ['Кофейня'], favorites: ['Кофейня'] }],
          ])
        }
        toggleFavorite={toggleFavorite}
        close={vi.fn()}
        save={vi.fn()}
      />
    )
    fireEvent.click(screen.getByRole('button', { name: 'Продукты' }))
    expect(screen.getByRole('button', { name: 'Ozon' })).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Кофейня' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Кафе' }))
    expect(screen.getByRole('button', { name: 'Кофейня' })).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Ozon' })).toBeNull()
  })

  it('uses the page language for an empty or whitespace-only account name', async () => {
    const save = vi.fn()
    renderRussian(<AccountsEditor accounts={[]} close={vi.fn()} save={save} />)
    const name = screen.getByRole('textbox', { name: t.name })
    const add = screen.getByRole('button', { name: t.addAccount })
    fireEvent.click(add)
    expect(await screen.findByText(t.requiredName)).toBeVisible()
    fireEvent.change(name, { target: { value: '   ' } })
    fireEvent.click(add)
    expect(await screen.findByText(t.requiredName)).toBeVisible()
    expect(name).toHaveAccessibleDescription(t.requiredName)
    expect(save).not.toHaveBeenCalled()
  })

  it('uses the page language for an empty trip name', async () => {
    const addTrip = vi.fn()
    renderRussian(
      <TripsPanel
        rows={[]}
        accounts={[]}
        trips={[]}
        edit={vi.fn()}
        addTrip={addTrip}
        openExpense={vi.fn()}
        changeTripMode={vi.fn()}
        tripModeReady
      />
    )
    fireEvent.click(screen.getByRole('button', { name: t.newTrip }))
    fireEvent.click(screen.getByRole('button', { name: t.save }))
    expect(await screen.findByText(t.requiredName)).toBeVisible()
    expect(screen.getByRole('textbox', { name: t.name })).toHaveAccessibleDescription(
      t.requiredName
    )
    expect(addTrip).not.toHaveBeenCalled()
  })
})
