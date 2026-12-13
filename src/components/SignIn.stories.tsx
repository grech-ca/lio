import type { Meta, StoryObj } from '@storybook/react-vite'
import { SignIn } from './SignIn'

const meta = {
  title: 'Forms/Sign in',
  component: SignIn,
  args: { onSignIn: async () => 'Check your username and password and try again.' },
} satisfies Meta<typeof SignIn>

export default meta
type Story = StoryObj<typeof meta>
export const Default: Story = {}
export const SlowConnection: Story = {
  args: { onSignIn: () => new Promise<string>(resolve => setTimeout(() => resolve('Try signing in again.'), 3000)) },
}
