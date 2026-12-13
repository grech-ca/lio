import type { Meta, StoryObj } from '@storybook/react-vite'
import { Avatar } from './Avatar'

const meta = {
  title: 'Identity/Avatar',
  component: Avatar,
  args: { name: 'Alex Morgan', size: 44 },
} satisfies Meta<typeof Avatar>

export default meta
type Story = StoryObj<typeof meta>
export const Default: Story = {}
export const SingleName: Story = { args: { name: 'Sam' } }
export const Large: Story = { args: { name: 'Élodie Marie Laurent', size: 96 } }
