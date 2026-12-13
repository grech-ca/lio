import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, waitFor } from 'storybook/test'
import { Button } from './Button'

const meta = {
  title: 'Controls/Button',
  component: Button,
  args: { children: 'Review request', disabled: false, variant: 'primary', size: 'medium' },
  argTypes: {
    variant: { control: 'radio', options: ['primary', 'secondary', 'outline'] },
    size: { control: 'radio', options: ['medium', 'large'] },
    children: { control: 'text' },
  },
} satisfies Meta<typeof Button>

export default meta
type Story = StoryObj<typeof meta>
export const Primary: Story = {}
export const Secondary: Story = { args: { variant: 'secondary' } }
export const Outline: Story = { args: { variant: 'outline' } }
export const Large: Story = { args: { size: 'large' } }
export const Disabled: Story = { args: { disabled: true } }
export const Loading: Story = {
  args: { children: 'Approve', pending: true, loadingLabel: 'Approving…' },
  play: async ({ canvas }) => {
    const button = canvas.getByRole('button')
    await expect(button).toBeDisabled()
    await waitFor(() => expect(button).toHaveAccessibleName('Approving…'))
  },
}
