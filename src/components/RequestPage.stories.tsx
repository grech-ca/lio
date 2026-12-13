import type { Meta, StoryObj } from '@storybook/react-vite'
import { RequestPage } from './RequestPage'

const meta = {
  title: 'Requests/RequestPage',
  component: RequestPage,
  parameters: { layout: 'fullscreen' },
  args: { children: <h1 className="text-4xl font-semibold">New request</h1> },
} satisfies Meta<typeof RequestPage>
export default meta
type Story = StoryObj<typeof meta>
export const Default: Story = {}
export const Wide: Story = { args: { wide: true } }
