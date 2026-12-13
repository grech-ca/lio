import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn, waitFor, within } from 'storybook/test'
import { Toaster } from 'sonner'
import { RequestForm } from './RequestForm'

const meta = {
  title: 'Forms/RequestForm',
  component: RequestForm,
  parameters: { layout: 'fullscreen' },
  decorators: [Story => <div className="mx-auto max-w-[54rem] px-6 py-12"><Story /><Toaster position="top-right" offset={24} mobileOffset={16} /></div>],
  args: {
    currencies: ['EUR', 'GBP', 'USD'],
    groups: [{ id: 31, name: 'Software' }, { id: 4, name: 'Consulting' }],
    onSubmit: async () => ({ id: 'ade742ab-52fb-4df4-9f58-49be865fd3c1' }),
  },
} satisfies Meta<typeof RequestForm>
export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
export const SlowConnection: Story = {
  args: { onSubmit: async () => {
    await new Promise(resolve => setTimeout(resolve, 3000))
    return { id: 'ade742ab-52fb-4df4-9f58-49be865fd3c1' }
  } },
}
export const SubmissionError: Story = {
  args: { onSubmit: fn(async () => { throw new Error('Offline') }) },
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.type(canvas.getByLabelText('Subject'), 'Design licenses')
    await userEvent.type(canvas.getByLabelText('Supplier name'), 'Studio GmbH')
    await userEvent.type(canvas.getByLabelText('Supplier VAT ID'), 'DE123456789')
    const group = canvas.getByRole('combobox', { name: 'Commodity group' })
    await userEvent.type(group, 'soft')
    await expect(canvas.getByRole('option', { name: 'Software' })).toBeVisible()
    await expect(canvas.queryByRole('option', { name: 'Consulting' })).not.toBeInTheDocument()
    await userEvent.keyboard('{Enter}')
    await userEvent.type(canvas.getByRole('combobox', { name: 'Unit' }), 'licenses')
    await userEvent.type(canvas.getByLabelText('Description'), 'Team licenses')
    await userEvent.type(canvas.getByLabelText(/Price per unit \(/), '1500')
    await userEvent.click(canvas.getByText('Add item'))
    const second = canvas.getByRole('group', { name: 'Item 2' })
    await waitFor(() => expect(second.parentElement).toHaveStyle({ opacity: '1' }))
    await userEvent.click(canvas.getByRole('button', { name: 'Remove item 2' }))
    await waitFor(() => expect(second).not.toBeInTheDocument())
    await userEvent.click(canvas.getByText('Submit request'))
    await expect(args.onSubmit).toHaveBeenCalledWith(expect.objectContaining({ commodityGroupId: 31 }))
    await expect(canvas.getByRole('alert')).toHaveTextContent('Could not submit')
    await expect(canvas.getByLabelText('Subject')).toHaveValue('Design licenses')
  },
}

export const Discounts: Story = {
  args: { onSubmit: fn(async () => ({ id: 'ade742ab-52fb-4df4-9f58-49be865fd3c1' })) },
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.type(canvas.getByLabelText('Subject'), 'License renewal')
    await userEvent.type(canvas.getByLabelText('Supplier name'), 'Studio GmbH')
    await userEvent.type(canvas.getByLabelText('Supplier VAT ID'), 'DE123456789')
    await userEvent.type(canvas.getByRole('combobox', { name: 'Commodity group' }), 'soft{Enter}')
    await userEvent.type(canvas.getByRole('combobox', { name: 'Unit' }), 'licenses')
    await userEvent.type(canvas.getByLabelText('Description'), 'Team licenses')
    const price = canvas.getByLabelText(/Price per unit/)
    await userEvent.type(price, '200,50{ArrowUp}')
    await expect(price).toHaveValue('200,50')
    const item = canvas.getByLabelText('Discount provided')
    const order = canvas.getByLabelText('Order discount')
    await expect(order).toBeVisible()
    await expect(order).not.toBeRequired()
    await expect(canvas.queryByLabelText('Item discount')).not.toBeInTheDocument()
    await userEvent.click(item)
    const discount = canvas.getByLabelText('Item discount')
    await expect(discount).toHaveFocus()
    await userEvent.keyboard('1.2.3')
    await expect(discount).toHaveAttribute('aria-invalid', 'true')
    await userEvent.click(canvas.getByText('Submit request'))
    await expect(args.onSubmit).not.toHaveBeenCalled()
    await userEvent.click(item)
    await waitFor(() => expect(canvas.queryByLabelText('Item discount')).not.toBeInTheDocument())
    await userEvent.click(item)
    await expect(canvas.getByLabelText('Item discount')).toHaveFocus()
    await userEvent.keyboard('10%')
    await userEvent.type(order, '12,50')
    await userEvent.click(canvas.getByText('Submit request'))
    await expect(await canvas.findByRole('link', { name: /Request created/ })).toHaveAttribute('href', '/orders/ade742ab-52fb-4df4-9f58-49be865fd3c1')
    await expect(args.onSubmit).toHaveBeenCalledWith(expect.objectContaining({
      discount: { type: 'fixed', value: 12.5 },
      orderLines: [expect.objectContaining({ unitPrice: 200.5, discount: { type: 'percentage', value: 10 } })],
    }))
  },
}

export const UnitSuggestions: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    const page = within(canvasElement.ownerDocument.body)
    const unit = canvas.getByRole('combobox', { name: 'Unit' })
    await expect(unit).toHaveValue('')
    await userEvent.type(unit, 'hours')
    await expect(page.queryByRole('listbox')).not.toBeInTheDocument()
    await userEvent.click(canvas.getByText('Add item'))
    const second = canvas.getByRole('group', { name: 'Item 2' })
    await waitFor(() => expect(second.parentElement).toHaveStyle({ opacity: '1' }))
    const combo = within(second).getByRole('combobox', { name: 'Unit' })
    await expect(combo).toHaveValue('')
    await userEvent.type(combo, 'ho')
    await userEvent.click(await page.findByRole('option', { name: 'hours' }))
    await expect(combo).toHaveValue('hours')
    await userEvent.click(combo)
    await expect(page.queryByRole('listbox')).not.toBeInTheDocument()
    await userEvent.clear(combo)
    await userEvent.type(combo, 'boxes')
    await expect(page.queryByRole('listbox')).not.toBeInTheDocument()
    await userEvent.tab()
    await expect(combo).toHaveValue('boxes')
  },
}

export const RequiredFields: Story = {
  play: async ({ canvas, userEvent }) => {
    const subject = canvas.getByLabelText('Subject')
    await userEvent.click(canvas.getByText('Submit request'))
    await expect(subject).toBeInvalid()
    await expect(canvas.getByLabelText('Order discount')).toBeValid()
    await expect(canvas.getByLabelText('Notes (optional)')).toBeValid()
    await userEvent.type(subject, 'New equipment')
    await expect(subject).toBeValid()
  },
}

export const IndependentTotals: Story = {
  play: async ({ canvas, userEvent }) => {
    const money = new Intl.NumberFormat(undefined, { style: 'currency', currency: 'EUR' })
    const first = within(canvas.getByRole('group', { name: 'Item 1' }))
    await userEvent.type(first.getByLabelText(/Price per unit/), '12,50')
    await userEvent.click(canvas.getByText('Add item'))
    const second = within(canvas.getByRole('group', { name: 'Item 2' }))
    await expect(first.getByText('Total cost')).toHaveTextContent(money.format(12.5))
    await expect(second.getByText('Total cost')).toHaveTextContent('—')
    const price = second.getByLabelText(/Price per unit/)
    await userEvent.type(price, 'bad')
    await expect(first.getByText('Total cost')).toHaveTextContent(money.format(12.5))
    await expect(canvas.getByRole('status')).toHaveTextContent('—')
    await userEvent.clear(price)
    await userEvent.type(price, '2')
    await expect(canvas.getByRole('status')).toHaveTextContent(money.format(14.5))
    await userEvent.type(canvas.getByLabelText('Order discount'), '20')
    await expect(first.getByText('Total cost')).toHaveTextContent(money.format(12.5))
    await expect(second.getByText('Total cost')).toHaveTextContent(money.format(2))
  },
}

export const ValidationMessages: Story = {
  play: async ({ canvas, userEvent }) => {
    const discount = canvas.getByLabelText('Order discount')
    await userEvent.type(discount, '110%')
    const message = await canvas.findByRole('alert')
    await waitFor(() => expect(message).toHaveStyle({ opacity: '1' }))
    await userEvent.clear(discount)
    await waitFor(() => expect(message).not.toBeInTheDocument())
    await userEvent.click(canvas.getByText('Submit request'))
    await expect(await canvas.findByText(/Enter a two-letter country code/)).toBeInTheDocument()
  },
}
