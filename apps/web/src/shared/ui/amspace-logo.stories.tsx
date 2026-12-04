import type { Meta, StoryObj } from '@storybook/nextjs-vite'

import { AMSpaceLogo } from './amspace-logo'

const meta = {
  title: 'shared/ui/AMSpaceLogo',
  component: AMSpaceLogo,
} satisfies Meta<typeof AMSpaceLogo>

export default meta
type Story = StoryObj<typeof meta>

export const Header: Story = {}

export const SignIn: Story = {
  args: { className: 'h-16' },
}
