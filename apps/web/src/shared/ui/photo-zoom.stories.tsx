import { useState } from 'react'
import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { expect, userEvent, within } from 'storybook/test'
import { ImageSlide } from 'yet-another-react-lightbox'

import { PhotoZoom } from './photo-zoom'

const files = [{ id: 'logo-dark' }, { id: 'logo-light' }]
function Viewer() {
  const [index, setIndex] = useState(0)
  return (
    <div className="grid h-96 grid-rows-[1fr_auto]">
      <PhotoZoom
        files={files}
        index={index}
        onView={setIndex}
        renderImage={({ id, width, height }) => (
          <ImageSlide
            rect={{ width, height }}
            slide={{ src: '/' + id + '.png', alt: id }}
            imageFit="contain"
          />
        )}
      />
    </div>
  )
}
const meta = { title: 'shared/ui/PhotoZoom', component: Viewer } satisfies Meta<typeof Viewer>
export default meta
export const Zoom: StoryObj<typeof meta> = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(canvas.getByRole('button', { name: 'Zoom out' })).toBeDisabled()
    await userEvent.click(canvas.getByRole('button', { name: 'Zoom in' }))
    await expect(await canvas.findByText('125%')).toBeVisible()
    await userEvent.click(canvas.getByRole('button', { name: 'Zoom out' }))
    await expect(await canvas.findByText('100%')).toBeVisible()
  },
}
