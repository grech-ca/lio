import type { Meta, StoryObj } from '@storybook/react-vite'
import { ExpandingRow } from './ExpandingRow'

const meta = {
  title: 'Forms/ExpandingRow',
  component: ExpandingRow,
  args: { label: 'Item 1', children: <p>Design suite licenses</p> },
} satisfies Meta<typeof ExpandingRow>
export default meta
export const Default: StoryObj<typeof meta> = {}
