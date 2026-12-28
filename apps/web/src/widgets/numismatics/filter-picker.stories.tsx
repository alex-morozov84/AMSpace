import { useState } from 'react'
import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { expect, userEvent, within } from 'storybook/test'

import { FilterPicker } from './filter-picker'

function YearFilter() {
  const [values, setValues] = useState<string[]>([])
  return (
    <FilterPicker
      title="Year"
      options={['1879', '2013', '2022']}
      values={values}
      change={setValues}
    />
  )
}

const meta = { title: 'widgets/Numismatics/FilterPicker', component: YearFilter } satisfies Meta<
  typeof YearFilter
>
export default meta

export const MultipleYears: StoryObj<typeof meta> = {
  play: async ({ canvasElement }) => {
    const trigger = within(canvasElement).getByLabelText('Year')
    const portal = within(canvasElement.ownerDocument.body)
    await userEvent.click(trigger)
    await userEvent.click(await portal.findByRole('option', { name: '1879' }))
    await userEvent.click(await portal.findByRole('option', { name: '2022' }))
    await userEvent.click(await portal.findByRole('button', { name: /Done.*2/ }))
    await expect(trigger).toHaveTextContent('1879, 2022')
    await userEvent.click(trigger)
    await userEvent.click(await portal.findByRole('button', { name: 'Clear selection' }))
    await expect(trigger).not.toHaveTextContent('1879')
    await userEvent.keyboard('{Escape}')
  },
}
