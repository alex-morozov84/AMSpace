import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { expect, userEvent, waitFor, within } from 'storybook/test'

import { Button } from './button'
import { Drawer, DrawerContent, DrawerTitle, DrawerTrigger } from './drawer'

const meta = { title: 'shared/ui/Drawer', component: Drawer } satisfies Meta<typeof Drawer>
export default meta
type Story = StoryObj<typeof meta>

export const Filters: Story = {
  render: () => (
    <Drawer>
      <DrawerTrigger render={<Button />}>Open filters</DrawerTrigger>
      <DrawerContent closeLabel="Close filters">
        <DrawerTitle>Filters</DrawerTitle>
        <label>
          <input type="checkbox" /> Show archived files
        </label>
      </DrawerContent>
    </Drawer>
  ),
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Open filters' }))
    const body = within(canvasElement.ownerDocument.body)
    const panel = await body.findByRole('dialog', { name: 'Filters' })
    await userEvent.click(within(panel).getByRole('checkbox', { name: 'Show archived files' }))
    await expect(within(panel).getByRole('checkbox')).toBeChecked()
    const close = within(panel).getByRole('button', { name: 'Close filters' })
    const { width, height } = close.getBoundingClientRect()
    await expect(width).toBeGreaterThanOrEqual(44)
    await expect(height).toBeGreaterThanOrEqual(44)
    await userEvent.click(close)
    await waitFor(() => expect(panel).not.toBeInTheDocument())
  },
}
