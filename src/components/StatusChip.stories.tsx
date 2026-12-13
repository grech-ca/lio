import type { Meta, StoryObj } from '@storybook/react-vite'
import { StatusChip } from './StatusChip'

const meta = {
  title: 'Requests/StatusChip',
  component: StatusChip,
  argTypes: { status: { control: 'radio', options: ['draft', 'open', 'in_progress', 'closed', 'rejected'] } },
} satisfies Meta<typeof StatusChip>
export default meta
type Story = StoryObj<typeof meta>
export const Draft: Story = { args: { status: 'draft' } }
export const Open: Story = { args: { status: 'open' } }
export const InProgress: Story = { args: { status: 'in_progress' } }
export const Completed: Story = { args: { status: 'closed' } }
export const Rejected: Story = { args: { status: 'rejected' } }
