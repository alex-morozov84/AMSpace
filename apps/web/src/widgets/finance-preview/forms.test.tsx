import type { ReactNode } from 'react'
import { NextIntlClientProvider } from 'next-intl'
import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import ru from '../../../messages/ru.json'

import { AccountsEditor } from './balance-editor'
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
