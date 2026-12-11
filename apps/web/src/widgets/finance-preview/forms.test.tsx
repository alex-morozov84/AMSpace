import type { ReactNode } from 'react'
import { NextIntlClientProvider } from 'next-intl'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import ru from '../../../messages/ru.json'

import { AccountsEditor, SnapshotEditor } from './balance-editor'
import { OperationEditor } from './editor'
import { financeKey } from './journal-api'
import { TripsPanel } from './trips'

const t = ru.financePreview

function renderRussian(ui: ReactNode, client = new QueryClient()) {
  vi.spyOn(navigator, 'language', 'get').mockReturnValue('en-US')
  return render(
    <NextIntlClientProvider locale="ru" messages={ru} timeZone="UTC">
      <QueryClientProvider client={client}>{ui}</QueryClientProvider>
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
    'guards unchanged edits and preserves the original instant with comment %s',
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
      const saveButton = screen.getByRole('button', { name: t.save })
      expect(saveButton).toBeDisabled()
      const amount = screen.getByRole('textbox', { name: t.amount })
      fireEvent.change(amount, { target: { value: '100' } })
      expect(saveButton).toBeEnabled()
      fireEvent.change(amount, { target: { value: '12.34' } })
      expect(saveButton).toBeDisabled()
      if (!note) {
        fireEvent.submit(saveButton.closest('form')!)
        expect(save).not.toHaveBeenCalled()
        return
      }
      fireEvent.click(screen.getByText(t.details))
      fireEvent.change(screen.getByRole('textbox', { name: t.note }), { target: { value: note } })
      fireEvent.click(saveButton)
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
    const second = {
      ...first,
      id: 'second',
      instant: '2026-12-01T10:00:37.456Z',
      balances: { cash: 4000 },
    }
    const third = { ...first, id: 'third', instant: '2026-12-01T10:00:58.000Z' }
    renderRussian(
      <SnapshotEditor
        point={third}
        points={[first, third, second]}
        accounts={[{ id: 'cash', name: 'Cash' }]}
        close={vi.fn()}
        save={save}
      />
    )
    const previous = screen.getByRole('textbox', { name: 'Cash / ' + t.sum })
    expect(previous.getAttribute('placeholder')).toMatch(/^40\s*₽$/)
    expect(screen.getByRole('button', { name: t.save })).toBeDisabled()
    fireEvent.change(screen.getByRole('textbox', { name: t.note }), {
      target: { value: 'Новый комментарий' },
    })
    fireEvent.click(screen.getByRole('button', { name: t.save }))
    await vi.waitFor(() =>
      expect(save).toHaveBeenCalledWith({ ...third, note: 'Новый комментарий' })
    )
  })

  it('updates the group subtotal and the overall total as balances are entered', () => {
    renderRussian(
      <SnapshotEditor
        points={[]}
        groups={[{ id: 'group', name: 'Яндекс' }]}
        accounts={[
          { id: 'card', name: 'Карта', groupId: 'group' },
          { id: 'deposit', name: 'Вклад', groupId: 'group' },
          { id: 'cash', name: 'Наличные' },
        ]}
        close={vi.fn()}
        save={vi.fn()}
      />
    )
    const fill = (name: string, value: string) =>
      fireEvent.change(screen.getByRole('textbox', { name: name + ' / ' + t.sum }), {
        target: { value },
      })
    fill('Карта', '100')
    fill('Вклад', '200')
    expect(screen.getByRole('button', { name: /Яндекс/ })).toHaveTextContent('300')
    expect(screen.getByText(/^Введено: 300/)).toBeVisible()
    fill('Наличные', '20')
    expect(screen.getByText(/^Всего: 320/)).toBeVisible()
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

  it.each([
    [t.placeOnce, false],
    [t.chooseAndAttachPlace, true],
  ])(
    'requires an attachment decision for a new category and a suggested place (%s)',
    async (label, attach) => {
      const owner = { userId: 'owner', contextSession: 'session' }
      const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } })
      const key = [...financeKey(owner), 'catalog-management', 'entries']
      client.setQueryData([...key, { kind: 'expense', quick: 'true' }], {
        pages: [{ items: [], next: null }],
        pageParams: [null],
      })
      client.setQueryData([...key, { kind: 'merchant', quick: 'true' }], {
        pages: [
          { items: [{ id: 'existing', name: 'Ozon', linked: false, favorite: true }], next: null },
        ],
        pageParams: [null],
      })
      const save = vi.fn()
      const user = userEvent.setup()
      renderRussian(
        <OperationEditor
          state={{ kind: 'expense' }}
          owner={owner}
          accounts={[]}
          trips={[]}
          toggleFavorite={vi.fn()}
          close={vi.fn()}
          save={save}
        />,
        client
      )
      fireEvent.change(screen.getByRole('textbox', { name: t.amount }), { target: { value: '42' } })
      fireEvent.change(screen.getByRole('combobox', { name: t.category }), {
        target: { value: 'Новая категория' },
      })
      await user.click(screen.getByRole('combobox', { name: t.place }))
      const option = await screen.findByRole('option', { name: 'Ozon' })
      expect(
        screen.queryByRole('button', { name: t.favorite.replace('{name}', 'Ozon') })
      ).toBeNull()
      await user.click(option)
      expect(save).not.toHaveBeenCalled()
      await user.click(await screen.findByRole('button', { name: label }))
      await user.click(screen.getByRole('button', { name: t.save }))
      await vi.waitFor(() =>
        expect(save).toHaveBeenCalledWith(
          expect.objectContaining({
            category: { value: 'Новая категория', mode: 'create' },
            merchant: { value: 'Ozon' },
            attachMerchant: attach,
          })
        )
      )
    }
  )

  it('saves typed catalog names without selecting a suggestion', async () => {
    const save = vi.fn()
    renderRussian(
      <OperationEditor
        state={{ kind: 'expense' }}
        accounts={[]}
        trips={[]}
        catalogs={{ expense: ['Продукты'], income: [], merchant: [] }}
        favorites={{ expense: [], income: [], merchant: [] }}
        toggleFavorite={vi.fn()}
        close={vi.fn()}
        save={save}
      />
    )
    fireEvent.change(screen.getByRole('textbox', { name: t.amount }), { target: { value: '42' } })
    fireEvent.change(screen.getByRole('combobox', { name: t.category }), {
      target: { value: 'продукты' },
    })
    fireEvent.change(screen.getByRole('combobox', { name: t.place }), {
      target: { value: 'Новый магазин' },
    })
    expect(screen.getByText(t.catalogAddOnSave)).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: t.save }))
    await vi.waitFor(() =>
      expect(save).toHaveBeenCalledWith(
        expect.objectContaining({
          category: { value: 'Продукты' },
          merchant: { value: 'Новый магазин', mode: 'create' },
        })
      )
    )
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

  it('only enables account rename when the name changes', () => {
    const save = vi.fn()
    renderRussian(
      <AccountsEditor accounts={[{ id: 'cash', name: 'Cash' }]} close={vi.fn()} save={save} />
    )
    fireEvent.click(screen.getByRole('button', { name: t.rename }))
    const name = screen.getByRole('textbox', { name: t.name })
    const saveButton = screen.getByRole('button', { name: t.save })
    expect(saveButton).toBeDisabled()
    fireEvent.change(name, { target: { value: 'Wallet' } })
    expect(saveButton).toBeEnabled()
    fireEvent.change(name, { target: { value: ' Cash ' } })
    expect(saveButton).toBeDisabled()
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
