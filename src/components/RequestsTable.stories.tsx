import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, waitFor, within } from 'storybook/test'
import { RequestsTable } from './RequestsTable'

const statuses = ['open', 'in_progress', 'closed', 'rejected'] as const
const requests = Array.from({ length: 21 }, (_, i) => ({
  id: `${(10000021 - i)}-ad1a-47b6-ae15-1108eb45de32`,
  title: ['Design software licenses', 'Conference room displays', 'Replacement keyboards', 'Office chairs'][i % 4],
  createdAt: '2026-03-03T11:00:00Z',
  updatedAt: '2026-03-04T11:00:00Z',
  totalCost: '2380.00',
  currency: 'EUR',
  requester: ['Alex Morgan', 'Élodie Laurent'][i % 2],
  status: statuses[i % 4],
}))

const meta = {
  component: RequestsTable,
  title: 'Requests/RequestsTable',
  parameters: { layout: 'fullscreen' },
  decorators: [Story => <div className="px-page py-12"><Story /></div>],
} satisfies Meta<typeof RequestsTable>
export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {
  args: { requests: requests.slice(0, 4) },
  play: async ({ canvas, canvasElement }) => {
    await expect(canvas.queryByRole('navigation')).not.toBeInTheDocument()
    await waitFor(() => expect(canvas.getByText('Completed')).toBeVisible())
    const polled = Array.from(canvasElement.querySelectorAll('[data-poll-id]'), row => row.getAttribute('data-poll-id'))
    await expect(polled).toEqual([requests[0].id, requests[1].id])
  },
}

export const Empty: Story = { args: { requests: [] } }
export const LongValues: Story = {
  args: { requests: [{
    ...requests[0], title: 'Annual support from International Manufacturing and Distribution Services GmbH',
    requester: 'Alexandra Marie Montgomery-Williams', totalCost: '9999999999999.99',
  }] },
}
export const Paginated: Story = {
  args: { requests },
  play: async ({ canvas, userEvent }) => {
    const pageSize = canvas.getAllByRole('link', { name: /^Open order/ }).length
    await expect([10, 20]).toContain(pageSize)
    const next = canvas.getByRole('button', { name: 'Next' })
    await userEvent.click(next)
    if (pageSize === 10) await userEvent.click(next)
    await expect(canvas.getAllByRole('link', { name: /^Open order/ })).toHaveLength(1)
    await expect(next).toBeDisabled()
    await userEvent.click(canvas.getByRole('button', { name: 'Previous' }))
    await expect(canvas.getAllByRole('link', { name: /^Open order/ })).toHaveLength(pageSize)
    if (pageSize === 10) await userEvent.click(canvas.getByRole('button', { name: 'Previous' }))
  },
}

export const ExactDates: Story = {
  args: { requests: [{ ...requests[0], createdAt: '2026-03-02T23:30:00Z' }] },
  play: async ({ canvas, canvasElement, userEvent }) => {
    const page = within(canvasElement.ownerDocument.body)
    const formatter = new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeStyle: 'long', timeZone: 'Europe/Berlin' })
    for (const [label, value, date] of [['Date added', '2026-03-02T23:30:00Z', '3 Mar 2026'], ['Date updated', requests[0].updatedAt, '4 Mar 2026']]) {
      const link = canvas.getByRole('link', { name: new RegExp(label) })
      await expect(link).toHaveTextContent(date)
      await userEvent.hover(link)
      await expect(await page.findByRole('tooltip')).toHaveTextContent(formatter.format(new Date(value)))
      await userEvent.keyboard('{Escape}')
      await userEvent.unhover(link)
      await waitFor(() => expect(page.queryByRole('tooltip')).not.toBeInTheDocument())
    }
  },
}

export const Draft: Story = {
  args: { requests: [{ ...requests[0], status: 'draft', title: '', totalCost: null }, requests[1]] },
  play: async ({ canvas }) => {
    await expect(canvas.getByText('Untitled request')).toBeInTheDocument()
    await expect(canvas.getByText('Untitled request').closest('tr')).not.toHaveAttribute('data-poll-id')
    await expect(canvas.getByRole('link', { name: /Edit draft/ })).toHaveAttribute('href', '/requests/new?draft=' + requests[0].id)
  },
}
