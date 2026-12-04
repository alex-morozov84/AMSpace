import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { FileTextIcon, XIcon } from 'lucide-react'
import { expect, fn, userEvent, within } from 'storybook/test'

import {
  Attachment,
  AttachmentAction,
  AttachmentActions,
  AttachmentContent,
  AttachmentDescription,
  AttachmentMedia,
  AttachmentTitle,
  AttachmentTrigger,
} from './attachment'

const meta = { title: 'shared/ui/Attachment', component: Attachment } satisfies Meta<
  typeof Attachment
>
export default meta
type Story = StoryObj<typeof meta>

const preview = fn()
const remove = fn()

export const File: Story = {
  render: () => (
    <Attachment>
      <AttachmentMedia>
        <FileTextIcon />
      </AttachmentMedia>
      <AttachmentContent>
        <AttachmentTitle>receipt.pdf</AttachmentTitle>
        <AttachmentDescription>PDF · 24 KB</AttachmentDescription>
      </AttachmentContent>
      <AttachmentTrigger aria-label="Preview receipt" onClick={preview} />
      <AttachmentActions>
        <AttachmentAction aria-label="Remove receipt" onClick={remove}>
          <XIcon />
        </AttachmentAction>
      </AttachmentActions>
    </Attachment>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(canvas.getByRole('button', { name: 'Remove receipt' }))
    await expect(remove).toHaveBeenCalledOnce()
    await expect(preview).not.toHaveBeenCalled()
    await userEvent.click(canvas.getByRole('button', { name: 'Preview receipt' }))
    await expect(preview).toHaveBeenCalledOnce()
  },
}
