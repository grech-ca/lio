import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect } from 'storybook/test'
import { Topbar } from './Topbar'

const meta = {
  title: 'Navigation/Topbar',
  component: Topbar,
  parameters: { layout: 'fullscreen' },
  args: { name: 'Alex Morgan', role: 'employee', onSignOut: async () => {} },
} satisfies Meta<typeof Topbar>

export default meta
type Story = StoryObj<typeof meta>
export const Default: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('link', { name: /home/i })).toHaveAttribute('href', '/')
  },
}
export const LongName: Story = {
  args: { name: 'Valentina García Fernández-Schneider', role: 'procurement_manager' },
}
export const NoRole: Story = { args: { role: null } }
export const SlowConnection: Story = {
  args: { onSignOut: () => new Promise<void>((_, reject) => setTimeout(() => reject(new Error()), 2000)) },
}
