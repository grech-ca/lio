import { z } from 'zod'
import { pricingSchema } from './pricing'

export const emptyLine = { description: '', unit: '', quantity: '1', unitPrice: '', discountEnabled: false, discount: '' }
const lineInput = z.object({
  description: z.string(), unit: z.string(), quantity: z.string(), unitPrice: z.string(),
  discountEnabled: z.boolean(), discount: z.string(),
})
export const formInput = z.object({
  title: z.string().max(100), vendorName: z.string(), vendorVatId: z.string(), commodityGroupId: z.string(),
  notes: z.string(), currency: z.union([z.literal(''), pricingSchema.shape.currency.removeDefault()]), taxRate: z.string(), pricesIncludeTax: z.boolean(),
  discount: z.string(), orderLines: z.array(lineInput).min(1),
})
export type FormValues = z.input<typeof formInput>

export const emptyForm: FormValues = {
  title: '', vendorName: '', vendorVatId: '', commodityGroupId: '', notes: '',
  currency: 'EUR', taxRate: '0', pricesIncludeTax: false, discount: '', orderLines: [emptyLine],
}

export const draftSchema = z.object({
  values: formInput,
  handledJob: z.uuid().optional(),
  quote: z.object({
    filename: z.string(), currency: z.string().nullable(),
    quotedTotal: pricingSchema.shape.quotedTotal.nullable(),
  }).optional(),
})

export type Draft = z.infer<typeof draftSchema>
