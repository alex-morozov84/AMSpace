import { act, fireEvent, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'

import { Dialog, DialogContent, DialogTitle } from './dialog'
import { FilePicker } from './file-picker'

vi.mock('next-intl', () => ({ useTranslations: () => (key: string) => key }))

it('keeps Escape inside a source menu while the trigger press is opening it', async () => {
  const descriptor = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'capture')
  Object.defineProperty(HTMLInputElement.prototype, 'capture', { configurable: true, value: '' })
  try {
    const changeParent = vi.fn()
    render(
      <Dialog open onOpenChange={changeParent}>
        <DialogContent closeLabel="Close">
          <DialogTitle>Profile</DialogTitle>
          <FilePicker
            label="Photo"
            accept={['image/jpeg']}
            maxFiles={1}
            maxBytes={10_000}
            camera="user"
            onFiles={vi.fn()}
          />
        </DialogContent>
      </Dialog>
    )
    const button = screen.getByRole('button', { name: 'Photo' })
    button.focus()
    fireEvent.pointerDown(button, { pointerType: 'mouse' })
    fireEvent.mouseDown(button, { button: 0 })
    fireEvent.keyDown(button, { key: 'Escape' })
    await act(() => new Promise<void>((done) => requestAnimationFrame(() => done())))
    expect(changeParent).not.toHaveBeenCalled()
    expect(button).toHaveAttribute('aria-expanded', 'false')
    expect(button).toHaveFocus()
    fireEvent.keyDown(button, { key: 'Escape' })
    expect(changeParent).toHaveBeenCalledWith(false, expect.anything())
  } finally {
    if (descriptor) Object.defineProperty(HTMLInputElement.prototype, 'capture', descriptor)
    else Reflect.deleteProperty(HTMLInputElement.prototype, 'capture')
  }
})

it('separates invalid files only for per-file intake and clears the native selection', async () => {
  const good = new File(['ok'], 'a.jpg', { type: 'image/jpeg' })
  const bad = new File(['bad'], 'b.heic', { type: 'image/heic' })
  const large = new File(['1234'], 'c.jpg', { type: 'image/jpeg' })
  const options = { label: 'Pick', maxFiles: 3, maxBytes: 3, accept: ['image/jpeg'] }
  const onFiles = vi.fn(),
    onBatch = vi.fn(),
    onReject = vi.fn()
  const { rerender } = render(<FilePicker {...options} onFiles={onFiles} onReject={onReject} />)
  const select = async (files: File[]) => {
    await act(async () => {
      fireEvent.change(screen.getByLabelText('Pick'), { target: { files } })
    })
  }
  await select([good, bad])
  expect(onReject).toHaveBeenCalledWith('invalidType')
  expect(onFiles).not.toHaveBeenCalled()
  rerender(<FilePicker {...options} onBatch={onBatch} onReject={onReject} />)
  await select([bad, good, large])
  expect(onBatch).toHaveBeenCalledWith([good], [bad, large])
  await select([bad])
  expect(onBatch).toHaveBeenLastCalledWith([], [bad])
  await select([good, good, good, good])
  expect(onReject).toHaveBeenLastCalledWith('count')
  expect(onBatch).toHaveBeenCalledTimes(2)
  expect(screen.getByLabelText('Pick')).toHaveValue('')
})
