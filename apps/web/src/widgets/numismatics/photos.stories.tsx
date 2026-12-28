import type { CoinImage } from '@amcore/shared'
import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { expect, within } from 'storybook/test'

import { LocalPhotos } from './photo-image'
import { Photos } from './photos'

const file: CoinImage = {
  id: 'local',
  state: 'ready',
  role: 'front',
  preview: false,
  createdAt: '2026-12-27',
}
const circle =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="48"/></svg>'
const local = new Map([[file.id, new File([circle], 'circle.svg', { type: 'image/svg+xml' })]])

const meta = {
  title: 'widgets/Numismatics/Photos',
  component: Photos,
  args: { files: [file], owner: { userId: 'owner', contextSession: 'story' } },
  decorators: [
    (Story) => (
      <LocalPhotos value={local}>
        <Story />
      </LocalPhotos>
    ),
  ],
} satisfies Meta<typeof Photos>
export default meta

export const SinglePhoto: StoryObj<typeof meta> = {
  args: { compact: true },
  play: async ({ canvasElement }) => {
    const button = within(canvasElement).getByRole('button', { name: /Front/ })
    const image = await within(button).findByAltText('')
    const frame = image.parentElement!
    await expect(image).toBeVisible()
    await expect(image).toHaveStyle({ objectFit: 'contain' })
    await expect(image.clientHeight).toBe(frame.clientHeight)
    await expect(image.clientWidth).toBe(frame.clientWidth)
  },
}
