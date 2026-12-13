import { useState } from 'react'
import type { Status } from '../requestStatus'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { Toaster } from 'sonner'
import { expect, fn, waitFor, within } from 'storybook/test'
import { RequestDetails } from './RequestDetails'
import { RequestPage } from './RequestPage'

const request = {
  id: 'ade742ab-52fb-4df4-9f58-49be865fd3c1', title: 'Design software licenses',
  vendorName: 'Studio GmbH', vendorVatId: 'DE123456789', group: 'Software', category: 'Information Technology',
  requester: 'Alex Weber', status: 'in_progress' as const, reviewer: 'Sam Wolf',
  rejectionReason: null, updatedAt: '2026-03-04T11:00:00Z', canReview: true,
  items: [
    { description: 'Design suite', unit: 'licenses', quantity: 10, unitPrice: 150, discount: { type: 'percentage' as const, value: 10 }, original: '1500.00', total: '1350.00' },
    { description: 'Team workspace', unit: 'seats', quantity: 5, unitPrice: 120, total: '600.00' },
  ],
  discount: { type: 'fixed' as const, value: 100 },
  currency: 'EUR', taxRate: 19, pricesIncludeTax: false, subtotal: '1850.00',
  tax: '351.50', total: '2201.50', original: '2320.50', notes: 'Annual renewal for the design team.',
}

const meta = {
  title: 'Requests/RequestDetails',
  component: RequestDetails,
  decorators: [Story => <RequestPage wide><Story /><Toaster position="top-right" /></RequestPage>],
  parameters: { layout: 'fullscreen' },
  args: { request, onChangeStatus: async () => {} },
} satisfies Meta<typeof RequestDetails>
export default meta
type Story = StoryObj<typeof meta>

export const Manager: Story = {
  args: { onChangeStatus: fn(async () => {}) },
  play: async ({ canvas, userEvent, args }) => {
    await expect(canvas.getByText('Updated at').nextElementSibling).toHaveTextContent('4 Mar 2026, 12:00')
    await expect(canvas.getByText('Category').nextElementSibling).toHaveTextContent('Information Technology')
    await expect(canvas.getByRole('heading', { level: 1 })).toHaveTextContent(/^Design software licenses$/)
    await waitFor(() => expect(canvas.getByRole('button', { name: 'Copy request number #ADE742AB' })).toBeVisible())
    for (const [action, status] of [['Reject', 'rejected'], ['Approve', 'closed']]) {
      const button = canvas.getByRole('button', { name: action })
      await userEvent.click(button)
      const dialog = canvas.getByRole('dialog')
      await userEvent.click(within(dialog).getByText('Cancel'))
      await waitFor(() => expect(dialog).not.toHaveAttribute('open'))
      await expect(args.onChangeStatus).not.toHaveBeenCalledWith(status)
      await userEvent.click(button)
      await expect(within(dialog).getByRole('button', { name: action })).toHaveFocus()
      await userEvent.keyboard('{Enter}')
      await waitFor(() => expect(dialog).not.toHaveAttribute('open'))
      await expect(args.onChangeStatus).toHaveBeenCalledWith(status)
    }
    await userEvent.click(canvas.getByText('Move back to Open'))
    await expect(args.onChangeStatus).toHaveBeenCalledWith('open')
  },
}
export const Open: Story = {
  args: { request: { ...request, status: 'open', reviewer: null }, onChangeStatus: fn(async () => {}) },
  play: async ({ canvas, userEvent, args }) => {
    await expect(canvas.queryByText('Reject')).not.toBeInTheDocument()
    await userEvent.click(canvas.getByText('Start review'))
    await expect(args.onChangeStatus).toHaveBeenCalledWith('in_progress')
  },
}
export const Employee: Story = {
  args: { request: { ...request, status: 'open', canReview: false, reviewer: null } },
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole('button', { name: 'Start review' })).not.toBeInTheDocument()
    await waitFor(() => expect(canvas.getByText('Item discount 10%')).toBeVisible())
    await expect(canvas.getByText('Order discount').nextElementSibling).toHaveTextContent(/100[.,]00/)
    await expect(canvas.queryByText('Reviewer')).not.toBeInTheDocument()
  },
}
export const LongRequest: Story = {
  args: { request: { ...request, vendorName: 'International Manufacturing and Distribution Services GmbH',
    items: Array.from({ length: 16 }, () => ({ ...request.items[1], unitPrice: 10000000, total: '50000000' })),
    discount: null, original: undefined, subtotal: '800000000', tax: '152000000', total: '952000000',
  } },
}
export const SlowConnection: Story = {
  args: { onChangeStatus: async () => { await new Promise(resolve => setTimeout(resolve, 3000)) } },
}
export const StartingReview: Story = {
  args: { ...SlowConnection.args, request: { ...request, status: 'open', reviewer: null } },
}
export const SaveError: Story = {
  args: { onChangeStatus: async () => { throw new Error('Offline') } },
}

export const ReviewTransitions: Story = {
  render: function ReviewTransitions({ request }) {
    const [status, setStatus] = useState<Status>('open')
    return <RequestDetails request={{
      ...request, status, reviewer: status === 'open' ? null : request.reviewer,
      canReview: status === 'open' || status === 'in_progress',
    }} onChangeStatus={async next => setStatus(next)} />
  },
}
