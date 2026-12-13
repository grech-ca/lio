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
    groups: [{ id: 31, name: 'Software', category: 'Information Technology' }, { id: 4, name: 'Consulting', category: 'General Services' }],
    onSubmit: async () => ({ id: 'ade742ab-52fb-4df4-9f58-49be865fd3c1' }),
  },
} satisfies Meta<typeof RequestForm>
export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = { args: {
    uploadOffer: async () => ({ id: crypto.randomUUID(), filename: 'offer.pdf', status: 'unavailable' as const, result: null }),
} }
export const CommodityGroups: Story = {
  play: async ({ canvas, userEvent }) => {
    const group = canvas.getByRole('combobox', { name: 'Commodity group' })
    const category = canvas.getByLabelText('Category')
    await expect(category).toHaveTextContent('—')
    await userEvent.click(group)
    const menu = within(canvas.getByRole('listbox'))
    await expect(menu.getByText('Information Technology')).toBeInTheDocument()
    await expect(menu.getByText('General Services')).toBeInTheDocument()
    await userEvent.click(menu.getByRole('option', { name: 'Software' }))
    await expect(category).toHaveTextContent('Information Technology')
    await userEvent.type(group, 'consult')
    await userEvent.keyboard('{Enter}')
    await expect(category).toHaveTextContent('General Services')
  },
}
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
    await userEvent.click(canvas.getByText('Submit a request'))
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
    await waitFor(() => expect(discount).toHaveFocus())
    await userEvent.keyboard('1.2.3')
    await expect(discount).toHaveAttribute('aria-invalid', 'false')
    await userEvent.click(canvas.getByText('Submit a request'))
    await expect(discount).toHaveAttribute('aria-invalid', 'true')
    await expect(args.onSubmit).not.toHaveBeenCalled()
    await userEvent.click(item)
    await waitFor(() => expect(canvas.queryByLabelText('Item discount')).not.toBeInTheDocument())
    await userEvent.click(item)
    await waitFor(() => expect(canvas.getByLabelText('Item discount')).toHaveFocus())
    await userEvent.keyboard('10%')
    await userEvent.type(order, '12,50')
    await userEvent.click(canvas.getByText('Submit a request'))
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
    const quantity = canvas.getByLabelText('Quantity')
    await userEvent.clear(quantity)
    await userEvent.clear(canvas.getByLabelText(/Tax rate/))
    await userEvent.click(canvas.getByLabelText('Discount provided'))
    await waitFor(() => expect(canvas.getByLabelText('Item discount')).toHaveFocus())
    await userEvent.click(canvas.getByText('Submit a request'))
    await expect(canvas.getAllByText('Required')).toHaveLength(5)
    await expect(quantity.closest('label')).toHaveTextContent('Required')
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
    await expect(canvas.getByRole('status', { name: 'Total cost' })).toHaveTextContent('—')
    await userEvent.clear(price)
    await userEvent.type(price, '2')
    await expect(canvas.getByRole('status', { name: 'Total cost' })).toHaveTextContent(money.format(14.5))
    await userEvent.type(canvas.getByLabelText('Order discount'), '20')
    await expect(first.getByText('Total cost')).toHaveTextContent(money.format(12.5))
    await expect(second.getByText('Total cost')).toHaveTextContent(money.format(2))
  },
}

export const ValidationMessages: Story = {
  play: async ({ canvas, userEvent }) => {
    const discount = canvas.getByLabelText('Order discount')
    await userEvent.type(discount, '110%')
    await userEvent.tab()
    await expect(canvas.queryByRole('alert')).not.toBeInTheDocument()
    await expect(discount).toHaveAttribute('aria-invalid', 'false')
    await userEvent.click(canvas.getByText('Submit a request'))
    const message = await canvas.findByText('Enter a percentage up to 100%.')
    await waitFor(() => expect(message).toHaveStyle({ opacity: '1' }))
    await userEvent.clear(discount)
    await waitFor(() => expect(message).not.toBeInTheDocument())
    await userEvent.click(canvas.getByText('Submit a request'))
    await userEvent.type(canvas.getByLabelText(/Supplier VAT ID/), 'DE')
    await expect(await canvas.findByText(/Use a country code/)).toBeInTheDocument()
  },
}

const readyJob = {
  id: '23b07610-2ae9-4eaf-8949-0bd7693ee919', filename: 'offer.pdf', status: 'ready' as const, result: {
    title: 'Design licenses', vendorName: 'International Creative Software and Design Services GmbH',
    vendorVatId: 'DE123456789', commodityGroupId: 31, currency: 'EUR',
    taxRate: 0, pricesIncludeTax: true, discount: null, quotedTotal: 2100,
    orderLines: [{ description: 'Team licenses', quantity: 10, unit: 'licenses', unitPrice: 123456789, discount: null }],
  },
}

export const Upload: Story = {
  args: {
    intakeEnabled: true,
    uploadOffer: async (_pdf, filename) => ({ ...readyJob, id: crypto.randomUUID(), filename }),
  },
}

export const ReopenedOffer: Story = {
  args: { ...Upload.args, initialJob: readyJob, onEdit: fn() },
  play: async ({ canvas, args }) => {
    await expect(canvas.getByLabelText('Subject')).toHaveValue('Design licenses')
    await waitFor(() => expect(args.onEdit).toHaveBeenCalledWith(expect.objectContaining({ handledJob: readyJob.id })))
  },
}

export const PendingOffer: Story = {
  args: {
    ...Upload.args,
    initialJob: { ...readyJob, status: 'processing', result: null },
    getJob: async () => readyJob,
  },
  play: async ({ canvas, userEvent }) => {
    const subject = canvas.getByLabelText('Subject')
    await userEvent.type(subject, 'Manual entry')
    const apply = await canvas.findByRole('button', { name: 'Apply' }, { timeout: 5000 })
    await expect(subject).toHaveValue('Manual entry')
    await userEvent.click(apply)
    await expect(subject).toHaveValue('Design licenses')
  },
}

export const Offer: Story = {
  args: Upload.args,
  play: async ({ canvas, userEvent }) => {
    const banner = canvas.getByRole('button', { name: /Choose a file/ })
    const subject = canvas.getByLabelText('Subject')
    const top = subject.getBoundingClientRect().top
    const dataTransfer = new DataTransfer()
    dataTransfer.items.add(new File(['offer'], 'offer.pdf', { type: 'application/pdf' }))
    banner.dispatchEvent(new DragEvent('dragover', { bubbles: true, dataTransfer }))
    await expect(await canvas.findByText('Drop your PDF here')).toBeInTheDocument()
    banner.dispatchEvent(new DragEvent('drop', { bubbles: true, dataTransfer }))
    await expect(canvas.queryByText('Send to OpenAI')).not.toBeInTheDocument()
    await expect(await canvas.findByRole('button', { name: 'Replace offer' })).toBeEnabled()
    await waitFor(() => expect(canvas.getByText('offer.pdf')).toBeVisible())
    await expect(subject.getBoundingClientRect().top).toBe(top)
    await expect(canvas.queryByText(/Details added from/)).not.toBeInTheDocument()
    await expect(canvas.queryByRole('button', { name: 'Suggest group' })).not.toBeInTheDocument()
    await waitFor(() => expect(canvas.getByText('The totals don’t match')).toBeVisible(), { timeout: 2500 })
    await waitFor(() => expect(canvas.getByText('Software')).toBeVisible())
    await expect(canvas.getByRole('alert')).toHaveTextContent('EUR 2100.00')
    await expect(canvas.getByRole('button', { name: 'Submit a request' })).toBeDisabled()
    await userEvent.click(canvas.getByLabelText(/I checked/))
    await expect(canvas.getByRole('button', { name: 'Submit a request' })).toBeEnabled()
  },
}

export const IntakeError: Story = {
  args: {
    uploadOffer: async () => {
      await new Promise(resolve => setTimeout(resolve, 600))
      return { id: crypto.randomUUID(), filename: 'offer.pdf', status: 'failed' as const, result: null }
    },
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.upload(canvas.getByLabelText('Vendor offer'), new File(['offer'], 'offer.pdf', { type: 'application/pdf' }))
    await waitFor(() => expect(canvas.getByText('Preparing your PDF locally…')).toBeVisible())
    await expect(canvas.getByLabelText('Subject')).toBeDisabled()
    await expect(await canvas.findByRole('alert')).toHaveTextContent('Could not read')
    await userEvent.type(canvas.getByLabelText('Subject'), 'Design licenses')
    await expect(canvas.getByLabelText('Subject')).toHaveValue('Design licenses')
  },
}

export const Analyzing: Story = {
  args: { uploadOffer: async () => ({ id: crypto.randomUUID(), filename: 'Supplier offer.pdf', status: 'processing' as const, result: null }) },
  play: async ({ canvas, userEvent }) => {
    await userEvent.upload(canvas.getByLabelText('Vendor offer'), new File(['offer'], 'Supplier offer.pdf', { type: 'application/pdf' }))
    await waitFor(() => expect(canvas.getByText('AI is analyzing your document…')).toBeVisible())
    await expect(canvas.getByText('Supplier offer.pdf')).toBeVisible()
  },
}

export const ApplyOffer: Story = {
  args: Upload.args,
  play: async ({ canvas, userEvent }) => {
    const subject = canvas.getByLabelText('Subject')
    await userEvent.type(subject, 'Original')
    const file = new File(['offer'], 'offer.pdf', { type: 'application/pdf' })
    await userEvent.upload(canvas.getByLabelText('Vendor offer'), file)
    await userEvent.click(await canvas.findByRole('button', { name: 'Dismiss' }))
    await expect(subject).toHaveValue('Original')
    await userEvent.upload(canvas.getByLabelText('Vendor offer'), file)
    const apply = await canvas.findByRole('button', { name: 'Apply' })
    await expect(subject).toHaveValue('Original')
    await userEvent.click(apply)
    await expect(subject).toHaveValue('Design licenses')
  },
}

export const WithoutKey: Story = {
  args: Default.args,
  play: async ({ canvas, userEvent }) => {
    await userEvent.upload(canvas.getByLabelText('Vendor offer'), new File(['offer'], 'offer.pdf', { type: 'application/pdf' }))
    await expect(await canvas.findByText(/PDF processed locally/)).toBeVisible()
    await expect(canvas.queryByText('Send to OpenAI')).not.toBeInTheDocument()
    await expect(canvas.getByLabelText('Subject')).toBeEnabled()
  },
}

export const CorrectedTotal: Story = {
  args: Upload.args,
  play: async ({ canvas, userEvent }) => {
    await userEvent.upload(canvas.getByLabelText('Vendor offer'), new File(['offer'], 'offer.pdf', { type: 'application/pdf' }))
    await waitFor(() => expect(canvas.getByText('The totals don’t match')).toBeVisible(), { timeout: 2500 })
    const discount = canvas.getByLabelText('Order discount')
    for (const value of ['0', '0%', '0,00']) {
      await userEvent.clear(discount)
      await userEvent.type(discount, value)
      await expect(canvas.getByText('The totals don’t match')).toBeVisible()
    }
    const price = canvas.getByLabelText(/Price per unit/)
    await userEvent.clear(price)
    await userEvent.type(price, '210')
    await expect(canvas.queryByRole('alert')).not.toBeInTheDocument()
    await expect(canvas.getByText('Offer total EUR 2100.00')).toBeInTheDocument()
  },
}

export const SuggestGroup: Story = {
  args: { intakeEnabled: true, suggestGroup: fn(async () => ({ commodityGroupId: 31 })) },
  play: async ({ canvas, userEvent, args }) => {
    const button = canvas.getByRole('button', { name: 'Suggest group' })
    await expect(button).toBeDisabled()
    await userEvent.type(canvas.getByLabelText('Subject'), 'Unrelated subject')
    await expect(button).toBeDisabled()
    await userEvent.type(canvas.getByLabelText('Description'), 'Team licenses')
    await userEvent.click(button)
    await expect(args.suggestGroup).toHaveBeenCalledWith('Team licenses')
    await expect(await canvas.findByText('Software')).toBeVisible()
    await expect(canvas.getByLabelText('Category')).toHaveTextContent('Information Technology')
  },
}

export const SuggestGroupError: Story = {
  args: { intakeEnabled: true, suggestGroup: async () => {
    await new Promise(resolve => setTimeout(resolve, 900))
    throw new Error('Offline')
  } },
}
