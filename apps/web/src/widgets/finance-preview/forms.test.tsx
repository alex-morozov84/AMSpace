import type { ReactNode } from 'react'
import { NextIntlClientProvider } from 'next-intl'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { combineMessages } from '@/i18n/catalogue'
import { apiClient } from '@/shared/api'
import { currentUserKey } from '@/shared/api/query-session'

import product from '../../../messages/product/ru.json'
import core from '../../../messages/ru.json'

import { AccountEditor } from './account-editor'
import { accountLabels, scopeItems } from './account-labels'
import { AccountsEditor, SnapshotEditor } from './balance-editor'
import { CatalogPrototype } from './catalog-prototype'
import { OperationEditor } from './editor'
import { financeKey } from './journal-api'
import type { Operation } from './model'
import { filterCategories } from './server-filters'
import { TripsPanel } from './trips'

const ru = combineMessages(core, product)
const t = ru.financePreview

function renderRussian(ui: ReactNode, client = new QueryClient()) {
  vi.spyOn(navigator, 'language', 'get').mockReturnValue('en-US')
  return render(ui, {
    wrapper: ({ children }) => (
      <NextIntlClientProvider locale="ru" messages={ru} timeZone="UTC">
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      </NextIntlClientProvider>
    ),
  })
}

afterEach(() => vi.restoreAllMocks())

describe('finance preview forms', () => {
  it('only enables catalog save for a real change and protects an edited draft', async () => {
    const user = userEvent.setup()
    const c = t.catalogPrototype
    renderRussian(<CatalogPrototype />)
    const button = (name: string) => screen.getByRole('button', { name })
    await user.click(button(c.groceries))
    const input = screen.getByRole('textbox', { name: c.name })
    expect(button(c.save)).toBeDisabled()
    fireEvent.change(input, { target: { value: c.groceries + ' ' } })
    expect(button(c.save)).toBeDisabled()
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
    await user.click(button(c.choosePlaces))
    const grocery = screen.getByRole('checkbox', { name: c.sellerGrocery })
    expect(grocery).toBeChecked()
    await user.click(grocery)
    expect(button(c.save)).toBeEnabled()
    expect(
      screen.queryByRole('button', { name: c.favoritePlace.replace('{place}', c.sellerGrocery) })
    ).not.toBeInTheDocument()
    await user.click(grocery)
    expect(button(c.save)).toBeDisabled()
    const star = button(c.favoritePlace.replace('{place}', c.sellerGrocery))
    await user.click(star)
    expect(star).toHaveAttribute('aria-pressed', 'true')
    expect(grocery).toBeChecked()
    expect(button(c.save)).toBeEnabled()
    await user.click(star)
    expect(button(c.save)).toBeDisabled()
    fireEvent.change(input, { target: { value: c.cafe } })
    await user.click(button(c.cancel))
    await user.click(button(c.continueEditing))
    expect(input).toHaveValue(c.cafe)
    expect(button(c.save)).toBeEnabled()
  })

  it('toggles an income favorite without opening the editor and rolls back a failed save', async () => {
    const owner = { userId: 'owner', contextSession: 'session' }
    const id = crypto.randomUUID()
    const name = 'Зарплата'
    const patch = vi.spyOn(apiClient, 'patch').mockRejectedValue(new Error('offline'))
    vi.spyOn(apiClient, 'get').mockImplementation(async (path) => {
      if (path.includes('/groups')) return { items: [] }
      const category = { id, name, linked: false, favorite: false, archived: false, groupId: null }
      return { items: path.includes('kind=income') ? [category] : [], next: null }
    })
    renderRussian(<CatalogPrototype owner={owner} initialTab="income" />)
    const star = await screen.findByRole('button', { name: t.favorite.replace('{name}', name) })
    await userEvent.click(star)
    await screen.findByRole('alert')
    expect(patch).toHaveBeenCalledWith(
      '/finance/catalog/entries',
      { id, favorite: true },
      expect.anything()
    )
    expect(star).toHaveAttribute('aria-pressed', 'false')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('saves optional contacts separately and clears them without renaming a source', async () => {
    const owner = { userId: 'owner', contextSession: 'session' }
    const client = new QueryClient()
    client.setQueryData(currentUserKey, {
      user: { id: owner.userId },
      contextSession: owner.contextSession,
    })
    const item = { id: crypto.randomUUID(), name: 'Studio', favorite: false, archived: false }
    const fields = {
      contact: null,
      email: 'test@example.test',
      telegram: 'original',
      phone: '89000000000',
      note: null,
    }
    vi.spyOn(apiClient, 'get').mockImplementation(async (path) => {
      if (path.endsWith(item.id)) return { ...item, ...fields, merchant: null, operations: 1 }
      if (path.includes('/sources')) return { items: [item], exact: false }
      return path.includes('/groups') ? { items: [] } : { items: [], next: null }
    })
    const patch = vi.spyOn(apiClient, 'patch').mockResolvedValue(item)
    const user = userEvent.setup()
    renderRussian(<CatalogPrototype owner={owner} initialTab="sources" />, client)
    await user.click(await screen.findByRole('button', { name: item.name }))
    const email = await screen.findByLabelText(t.sources.email)
    const save = screen.getByRole('button', { name: t.catalogPrototype.save })
    expect(save).toBeDisabled()
    const phone = screen.getByLabelText(t.sources.phone)
    const telegram = screen.getByLabelText(t.sources.telegram)
    fireEvent.change(phone, { target: { value: '+7123' } })
    fireEvent.change(telegram, { target: { value: 'not a handle' } })
    await user.click(save)
    expect(await screen.findByText(t.sources.phoneError)).toBeVisible()
    expect(screen.getByText(t.sources.telegramError)).toBeVisible()
    expect(patch).not.toHaveBeenCalled()
    fireEvent.change(phone, { target: { value: '89000000000' } })
    fireEvent.blur(phone)
    expect(phone).toHaveValue('+7 (900) 000-00-00')
    fireEvent.change(phone, { target: { value: '+44 20 0000 0000' } })
    fireEvent.blur(phone)
    expect(phone).toHaveValue('+44 20 0000 0000')
    fireEvent.change(telegram, { target: { value: 'https://t.me/username' } })
    fireEvent.blur(telegram)
    expect(telegram).toHaveValue('@username')
    await user.clear(email)
    await user.click(save)
    await screen.findByRole('button', { name: item.name })
    expect(patch).toHaveBeenCalledWith(
      '/finance/sources/' + item.id,
      {
        email: null,
        phone: '+44 20 0000 0000',
        telegram: '@username',
        expectedOperations: 1,
        name: item.name,
        expectedName: item.name,
        expectedMerchantId: null,
        merchantId: null,
      },
      expect.anything()
    )
    await user.click(await screen.findByRole('button', { name: item.name }))
    expect(await screen.findByLabelText(t.sources.phone)).toHaveValue('+7 (900) 000-00-00')
    expect(screen.getByLabelText(t.sources.telegram)).toHaveValue('@original')
    expect(screen.getByRole('button', { name: t.catalogPrototype.save })).toBeDisabled()
    await user.type(screen.getByLabelText(t.sources.note), 'Updated')
    await user.click(screen.getByRole('button', { name: t.catalogPrototype.save }))
    await vi.waitFor(() => expect(patch).toHaveBeenCalledTimes(2))
    expect(patch.mock.calls[1]?.[1]).toEqual({
      name: item.name,
      expectedName: item.name,
      merchantId: null,
      expectedMerchantId: null,
      expectedOperations: 1,
      note: 'Updated',
    })
  })

  it('saves payees and stars independently of an unsaved category rename', async () => {
    const owner = { userId: 'owner', contextSession: 'session' }
    const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } })
    client.setQueryData(currentUserKey, {
      user: { id: owner.userId },
      contextSession: owner.contextSession,
    })
    const c = t.catalogPrototype
    const category = {
      id: crypto.randomUUID(),
      name: c.cafe,
      linked: false,
      favorite: false,
      archived: false,
      groupId: null,
    }
    const payee = { ...category, id: crypto.randomUUID(), name: c.sellerGrocery }
    const patch = vi.spyOn(apiClient, 'patch').mockResolvedValue(undefined)
    vi.spyOn(apiClient, 'get').mockImplementation(async (path) => {
      if (path.includes('/groups')) return { items: [] }
      const search = new URLSearchParams(path.split('?')[1])
      const linked = patch.mock.calls.length > 0
      const items =
        search.get('kind') === 'expense'
          ? [category]
          : search.has('links') && !linked
            ? []
            : [{ ...payee, linked, favorite: linked }]
      return { items, next: null }
    })
    const user = userEvent.setup()
    const button = (name: string) => screen.getByRole('button', { name })
    renderRussian(<CatalogPrototype owner={owner} />, client)
    await user.click(await screen.findByRole('button', { name: c.cafe }))
    const input = screen.getByRole('textbox', { name: c.name })
    fireEvent.change(input, { target: { value: c.groceries } })
    await user.click(button(c.choosePlaces))
    await user.click(await screen.findByRole('checkbox', { name: payee.name }))
    const star = c.favoritePlace.replace('{place}', payee.name)
    await user.click(button(star))
    await user.click(button(c.savePlaces))
    await screen.findByRole('button', { name: c.choosePlaces })
    expect(patch).toHaveBeenCalledExactlyOnceWith(
      '/finance/catalog/entries',
      { id: category.id, changes: [{ id: payee.id, linked: true, favorite: true }] },
      expect.anything()
    )
    expect(await screen.findByRole('button', { name: star })).toHaveAttribute(
      'aria-pressed',
      'true'
    )
    expect(input).toHaveValue(c.groceries)
    fireEvent.change(input, { target: { value: c.cafe } })
    expect(button(c.save)).toBeDisabled()
  })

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
    expect(previous).toHaveAccessibleDescription(/40\s*₽$/)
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
        initialAt="2026-12-13T10:00"
        points={[
          { id: 'old', at: '2026-10-10T10:00', balances: { card: 10000, deposit: 20000 } },
          { id: 'next', at: '2026-12-14T10:00', balances: { card: 50000 } },
        ]}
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
    expect(screen.getByRole('textbox', { name: 'Карта / ' + t.sum })).toHaveValue('100')
    expect(screen.getByRole('textbox', { name: 'Вклад / ' + t.sum })).toHaveValue('200')
    expect(screen.getByRole('textbox', { name: 'Наличные / ' + t.sum })).toHaveValue('')
    fill('Карта', '101')
    expect(screen.getByText(/^Введено: 301/)).toBeVisible()
    fill('Карта', '100')
    const card = screen.getByRole('checkbox', { name: 'Карта' })
    fireEvent.click(card)
    expect(screen.getByText(/^Введено: 200/)).toBeVisible()
    fireEvent.click(card)
    expect(screen.getByRole('textbox', { name: 'Карта / ' + t.sum })).toHaveValue('100')
    expect(screen.getByRole('button', { name: /Яндекс/ })).toHaveTextContent('300')
    expect(screen.getByText(/^Введено: 300/)).toBeVisible()
    expect(screen.getByRole('button', { name: t.save })).toBeDisabled()
    fill('Наличные', '20')
    expect(screen.getByRole('button', { name: t.save })).toBeEnabled()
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

  it('reuses the saved source and pending file on upload retry', async () => {
    const save = vi.fn()
    const file = new File(['receipt'], 'receipt.pdf', { type: 'application/pdf' })
    const owner = { userId: 'owner', contextSession: 'session' }
    vi.spyOn(apiClient, 'get').mockImplementation(async (path) =>
      path.includes('/sources') ? { items: [], exact: false } : { items: [], next: null }
    )
    const editor = (operation?: Operation) => (
      <OperationEditor
        state={{ kind: 'income', operation }}
        owner={owner}
        accounts={[]}
        trips={[]}
        serverFiles
        toggleFavorite={vi.fn()}
        close={vi.fn()}
        save={save}
        createAttachment={() => ({ name: file.name, file, url: 'blob:receipt' })}
      />
    )
    const view = renderRussian(editor())
    fireEvent.change(screen.getByRole('textbox', { name: t.amount }), { target: { value: '100' } })
    fireEvent.change(screen.getByLabelText(t.chooseFiles), { target: { files: [file] } })
    const user = userEvent.setup()
    const sourceInput = screen.getByRole('combobox', { name: /От кого/ })
    await user.click(sourceInput)
    fireEvent.change(sourceInput, {
      target: { value: 'Studio' },
    })
    await user.click(
      await screen.findByRole('button', { name: t.sources.create.replace('{name}', 'Studio') })
    )
    await user.click(screen.getByRole('button', { name: t.save }))
    await vi.waitFor(() => expect(save).toHaveBeenCalledTimes(1))
    const row = save.mock.calls[0]![0]
    expect(row.source).toEqual({ name: 'Studio' })
    const source = { id: crypto.randomUUID(), name: 'Studio' }
    view.rerender(editor({ ...row, files: [], source }))
    await user.click(screen.getByRole('button', { name: t.save }))
    await vi.waitFor(() => expect(save).toHaveBeenCalledTimes(2))
    expect(save.mock.calls[1]![0]).toMatchObject({ source, files: [{ file }] })
  })

  it('keeps legacy income details when changing only its category', async () => {
    const save = vi.fn()
    const old = {
      id: crypto.randomUUID(),
      kind: 'income' as const,
      amount: 100000,
      at: '2025-08-13T10:00',
      instant: '2025-08-13T07:00:00.000Z',
      category: { value: 'Проект Север' },
      account: 'cash',
      merchant: { value: 'Legacy' },
      description: 'Работа',
      note: 'Смета',
      files: [],
    }
    renderRussian(
      <OperationEditor
        state={{ kind: 'income', operation: old }}
        directoryMissing
        accounts={[]}
        trips={[]}
        catalogs={{ expense: [], income: ['Фриланс'], merchant: [] }}
        favorites={{ expense: [], income: ['Фриланс'], merchant: [] }}
        toggleFavorite={vi.fn()}
        close={vi.fn()}
        save={save}
      />
    )
    expect(screen.getByLabelText(t.category)).toHaveValue('Проект Север')
    expect(screen.queryByLabelText(t.place)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Фриланс' }))
    fireEvent.click(screen.getByRole('button', { name: t.save }))
    await vi.waitFor(() =>
      expect(save).toHaveBeenCalledWith(
        expect.objectContaining({ ...old, category: { value: 'Фриланс' } })
      )
    )
  })
  it('offers one shared label for matching categories in an unfiltered journal', () => {
    const options = { income: ['Прочее', 'Зарплата'], expense: ['Прочее', 'Кафе'], review: [] }
    expect(filterCategories(options, '')).toEqual(['Прочее', 'Кафе', 'Зарплата'])
    expect(filterCategories(options, 'income')).toEqual(options.income)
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

  it('keeps literal account names distinct from generated group labels', () => {
    const base = {
      archived: false,
      accountType: 'cash' as const,
      details: {},
      allowIncome: true,
      allowExpense: true,
    }
    const rows = accountLabels(
      {
        groups: [
          { id: 'a', name: 'Home' },
          { id: 'b', name: 'Work' },
        ],
        accounts: [
          { ...base, id: '1', groupId: 'a', name: 'Card' },
          { ...base, id: '2', groupId: 'b', name: 'Card' },
          { ...base, id: '3', groupId: null, name: 'Home / Card' },
        ],
        snapshots: [],
        revision: '0'.repeat(64),
        ungroupedAt: 2,
      },
      'Other'
    )
    expect(rows.map((row) => row.name)).toEqual(['Home / Card (1)', 'Work / Card', 'Home / Card'])
    const items = scopeItems(
      [
        { id: 'a', name: 'Home' },
        { id: 'b', name: 'Work' },
        { id: '', name: 'Other' },
      ],
      [
        { id: '1', groupId: 'a', name: 'Card' },
        { id: '2', groupId: 'a', name: 'Home / Card' },
      ],
      [
        {
          id: 'p',
          at: '2026-01-01T10:00',
          balances: { '1': 1, '2': 2 },
          accountGroups: { '1': 'b', '2': null },
        },
      ],
      'All'
    )
    expect(items.map((item) => item.label)).toEqual([
      'All',
      'Home',
      'Home / Card',
      'Home / Home / Card',
      'Work',
      'Other',
    ])
  })

  it('protects a preselected account that becomes unavailable instead of silently detaching it', () => {
    const save = vi.fn()
    renderRussian(
      <OperationEditor
        state={{ kind: 'expense', account: 'cash' }}
        accounts={[]}
        trips={[]}
        catalogs={{ expense: [], income: [], merchant: [] }}
        favorites={{ expense: [], income: [], merchant: [] }}
        toggleFavorite={vi.fn()}
        close={vi.fn()}
        save={save}
        createAttachment={vi.fn()}
        discardAttachment={vi.fn()}
      />
    )
    expect(screen.getByText(t.directory.unavailable)).toBeVisible()
    const submit = screen.getByRole('button', { name: t.save })
    expect(submit).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: t.noAccount }))
    expect(submit).toBeEnabled()
    expect(save).not.toHaveBeenCalled()
  })

  it('keeps new account settings intact and disables an unchanged or reverted edit', () => {
    const original = {
      id: crypto.randomUUID(),
      groupId: null,
      name: 'Cash',
      archived: false,
      accountType: 'cash' as const,
      allowExpense: true,
      allowIncome: true,
      details: { note: 'Home' },
    }
    const save = vi.fn()
    renderRussian(
      <AccountEditor
        original={original}
        data={{
          accounts: [original],
          groups: [],
          snapshots: [],
          ungroupedAt: 0,
          revision: '0'.repeat(64),
        }}
        save={save}
        error={null}
        busy={false}
        close={vi.fn()}
      />
    )
    const submit = screen.getByRole('button', { name: t.save })
    expect(submit).toBeDisabled()
    const name = screen.getByRole('textbox', { name: t.name })
    fireEvent.change(name, { target: { value: 'Wallet' } })
    expect(submit).toBeEnabled()
    fireEvent.change(name, { target: { value: ' Cash ' } })
    expect(submit).toBeDisabled()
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
