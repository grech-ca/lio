import Decimal from 'decimal.js'
import { z } from 'zod'

const Amount = Decimal.clone({ precision: 48, rounding: Decimal.ROUND_HALF_UP })
const maxTotal = 9_999_999_999_999.99
const decimal = (places: number, max: number) =>
  z.number().min(0).max(max).refine(n => new Amount(n).decimalPlaces() <= places, {
    message: `Use at most ${places} decimal places`,
  })

export const discountSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('percentage'), value: decimal(2, 100).positive() }),
  z.strictObject({ type: z.literal('fixed'), value: decimal(2, maxTotal).positive() }),
])
export type Discount = z.infer<typeof discountSchema>

export function parseDiscount(text: string): Discount {
  const match = /^([0-9]+(?:[.,][0-9]{1,2})?)\s*(%)?$/.exec(text.trim())
  return {
    type: match?.[2] ? 'percentage' : 'fixed',
    value: match ? Number(match[1].replace(',', '.')) : NaN,
  }
}

function discounted(base: Decimal, discount?: Discount) {
  if (!discount) return base
  return discount.type === 'fixed'
    ? base.minus(discount.value)
    : base.times(new Amount(100).minus(discount.value)).div(100)
}

const required = z.string().trim().min(1)
const lineFields = z.strictObject({
  description: required,
  unitPrice: decimal(4, 99_999_999_999.9999),
  quantity: decimal(4, 99_999_999_999.9999).positive(),
  unit: required,
  discount: discountSchema.optional(),
})
export const orderLineSchema = lineFields.refine(line => lineAmount(line).gte(0), {
  path: ['discount', 'value'], message: 'Discount exceeds the line amount',
})
export type OrderLine = z.infer<typeof lineFields>

function lineAmount(line: OrderLine): Decimal {
  return discounted(new Amount(line.unitPrice).times(line.quantity), line.discount)
}

export function previewLineTotal(line: OrderLine) {
  const result = orderLineSchema.safeParse(line)
  return result.success ? lineAmount(result.data).toFixed(2) : undefined
}

const currencies = new Set(Intl.supportedValuesOf('currency'))
const pricingFields = z.strictObject({
  orderLines: z.array(orderLineSchema).min(1),
  discount: discountSchema.optional(),
  currency: z.string().refine(code => currencies.has(code), 'Select a valid currency').default('EUR'),
  taxRate: decimal(2, 100),
  pricesIncludeTax: z.boolean().default(false),
  quotedTotal: decimal(2, maxTotal).optional(),
})
type Pricing = z.infer<typeof pricingFields>

function totals(input: Pricing) {
  const lines = input.orderLines.map(line => lineAmount(line).toDecimalPlaces(2))
  const sum = lines.reduce((a, b) => a.plus(b), new Amount(0))
  const base = discounted(sum, input.discount).toDecimalPlaces(2)
  const divisor = input.pricesIncludeTax ? new Amount(100).plus(input.taxRate) : 100
  const tax = base.times(input.taxRate).div(divisor).toDecimalPlaces(2)
  const total = input.pricesIncludeTax ? base : base.plus(tax)
  return { lines, tax, total }
}

export const pricingSchema = pricingFields.superRefine((input, ctx) => {
  const { total } = totals(input)
  if (total.lt(0)) ctx.addIssue({
    code: 'custom', path: ['discount', 'value'], message: 'Discount exceeds the order amount',
  })
  if (total.gt(maxTotal)) ctx.addIssue({
    code: 'custom', path: ['orderLines'], message: 'Total exceeds the supported amount',
  })
})

export const requestSchema = pricingSchema.safeExtend({
  title: required.max(100),
  vendorName: required,
  vendorVatId: required.toUpperCase().regex(/^[A-Z]{2}[A-Z0-9]{2,12}$/, 'Include the VAT country prefix'),
  commodityGroupId: z.int().positive(),
  notes: z.string().trim().optional(),
})

export function calculatePricing(input: z.input<typeof pricingSchema>) {
  const pricing = pricingSchema.parse(input)
  const { lines, tax, total } = totals(pricing)
  return {
    lineTotals: lines.map(line => line.toFixed(2)),
    subtotal: total.minus(tax).toFixed(2),
    tax: tax.toFixed(2),
    totalCost: total.toFixed(2),
    quoteMismatch: pricing.quotedTotal !== undefined && !total.eq(pricing.quotedTotal),
  }
}
