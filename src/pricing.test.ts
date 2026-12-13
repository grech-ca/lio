import assert from 'node:assert/strict'
import test from 'node:test'
import { calculatePricing, requestSchema, pricingSchema, previewLineTotal } from './pricing'

const line = (unitPrice: number, quantity = 1) => ({ description: 'Item', unit: 'pcs', unitPrice, quantity })
const fixed = (value: number) => ({ type: 'fixed' as const, value })
const percent = (value: number) => ({ type: 'percentage' as const, value })

test('matches all four supplied quotes with included positions and fees', () => {
  for (const [quotedTotal, orderLines] of [
    [1847.19, [{ ...line(894.08), discount: percent(20) }, line(622), line(215)]],
    [1759.01, [line(1467.61), line(10.55)]],
    [1546.99, [line(559, 1.28), line(25.13, 4.8), line(350), line(113.85)]],
    [2092.02, [line(1438), line(320)]],
  ] as const) {
    const result = calculatePricing({ quotedTotal, orderLines: [...orderLines], taxRate: 19 })
    assert.equal(result.totalCost, quotedTotal.toFixed(2))
    assert.equal(result.quoteMismatch, false)
  }
})

test('fixed line deduction applies once, then percentage discount and included VAT', () => {
  assert.deepEqual(calculatePricing({
    orderLines: [{ ...line(70, 2), discount: fixed(5) }, line(14)],
    discount: percent(20), pricesIncludeTax: true, taxRate: 19, quotedTotal: 149,
  }), { lineTotals: ['135.00', '14.00'], subtotal: '100.17', tax: '19.03', totalCost: '119.20', quoteMismatch: true })
})

test('rounds each line half up before a fixed request discount and exclusive tax', () => {
  const result = calculatePricing({
    orderLines: [line(1.005), line(1.005)], discount: fixed(1.02), taxRate: 19,
  })
  assert.equal(result.totalCost, '1.19')
})

test('rejects invalid numbers, discounts, extra keys and forged totals', () => {
  const valid = { orderLines: [line(1)], taxRate: 0 }
  for (const patch of [
    { orderLines: [] }, { currency: 'ABC' }, { taxRate: 101 }, { taxRate: -1 },
    { discount: percent(101) }, { discount: fixed(1.01) }, { discount: fixed(0.001) },
    { discount: { type: 'invalid', value: 1 } }, { totalCost: 0 },
    ...[line(1, 0), line(-1), line(0.00001), line(1, 0.00001), line(1e10, 1e10),
      { ...line(1), discount: fixed(2) }, { ...line(1), total: 1 }].map(item => ({ orderLines: [item] })),
  ]) assert.equal(pricingSchema.safeParse({ ...valid, ...patch }).success, false)
  const request = { ...valid, title: 'Query', vendorName: 'Vendor', vendorVatId: 'DE123456789', commodityGroupId: 1 }
  assert.ok(requestSchema.safeParse(request).success)
  for (const patch of [{ title: ' '.repeat(2) }, { title: 'a'.repeat(101) }, { vendorVatId: '!' }, { requesterId: 'fake' }])
    assert.equal(requestSchema.safeParse({ ...request, ...patch }).success, false)
})

test('previews valid items independently using the same rounding as the order', () => {
  const valid = { ...line(2.01), discount: percent(50) }
  const lines = [line(1, 0), valid, line(NaN), { ...line(1), discount: fixed(2) }, line(0)]
  assert.deepEqual(lines.map(previewLineTotal), [undefined, '1.01', undefined, undefined, '0.00'])
  assert.equal(previewLineTotal(valid), calculatePricing({ orderLines: [valid], taxRate: 0 }).lineTotals[0])
})
