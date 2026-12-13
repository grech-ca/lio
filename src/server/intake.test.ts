import assert from 'node:assert/strict'
import test from 'node:test'
import { PDFParse } from 'pdf-parse'
import { PDFDocument } from 'pdf-lib'
import { redact } from '../redact'
import { readOffer } from './readOffer'
import { extractOffer, intakeEnabled, pdfInput, reconcileOffer, suggestGroup, supportedVatId } from './intake'

const data = Buffer.from('%PDF-1.7\n%%EOF').toString('base64')

test('uses the VAT percentage instead of St-Kz and checks the quoted total before changing the price basis', () => {
  const source = 'Gesamtpreis St-Kz\n1.438,00 € 24\n320,00 € 24\nNettosumme\t1.758,00 €\nUmsatzsteuer\t19 %\t334,02 €\nGesamtsumme\t2.092,02 €'
  const draft = {
    title: null, vendorName: null, vendorVatId: null, commodityGroupId: null, currency: 'EUR',
    taxRate: 24, pricesIncludeTax: true, quotedTotal: 2092.02, discount: null,
    orderLines: [1438, 320].map(unitPrice => ({ description: null, quantity: 1, unit: null, unitPrice, discount: null })),
  }
  reconcileOffer(draft, source)
  assert.equal(draft.taxRate, 19)
  assert.equal(draft.pricesIncludeTax, false)

  const incomplete = { ...draft, orderLines: draft.orderLines.slice(0, 1), pricesIncludeTax: true }
  reconcileOffer(incomplete, source)
  assert.equal(incomplete.pricesIncludeTax, true)
  const mixed = { ...draft, taxRate: null }
  reconcileOffer(mixed, source + '\nUSt. 7,00 %')
  assert.equal(mixed.taxRate, null)
})

test('removes only documented extras that reconcile to the cent', () => {
  const line = (description: string, unitPrice: number, discount: string | null = null) =>
    ({ description, unitPrice, quantity: 1, unit: 'piece', discount })
  const picture = line('Picture', 894.08, '20,00%')
  const logo = line('Horizontal', 622)
  const alternative = line('Vertical', 430)
  const shipping = line('Shipping', 215)
  const offer = {
    title: null, vendorName: null, vendorVatId: null, commodityGroupId: null, currency: 'EUR',
    taxRate: 19, pricesIncludeTax: false, quotedTotal: 1847.19, discount: '20%',
    orderLines: [picture, logo, alternative, shipping],
  }
  const source = 'Alternativ: Logo vertikal\n5 Logo\nvertikal\n1,00 Stk. 430,00 430,00\n(Alt.) Gesamtgröße'
  for (const draft of [{ ...offer }, { ...offer, discount: null }, { ...offer, orderLines: [picture, logo, shipping] }]) {
    reconcileOffer(draft, source)
    assert.deepEqual(draft.orderLines, [picture, logo, shipping])
    assert.equal(draft.discount, null)
  }
  const unmatched = { ...offer, quotedTotal: 1847.18 }
  reconcileOffer(unmatched, source)
  assert.equal(unmatched.discount, '20%')
  assert.equal(unmatched.orderLines.length, 4)
  reconcileOffer(offer, 'No optional positions\nEndsumme 1.847,19 €')
  assert.equal(offer.orderLines.length, 4)

  const laptop = line('Laptop', 1467.61)
  const levy = line('Urheberrechtsabgabe', 10.55)
  const apple = { ...offer, quotedTotal: 1759.01, discount: null, orderLines: [laptop, line('Mehrwertsteuer 19%', 280.85), levy] }
  reconcileOffer(apple, 'MwSt.\nUrheberrechtsabgabe\nGesamtsumme (EUR)\n€1.467,61\n€280,85\n€10,55\n€1.759,01')
  assert.deepEqual(apple.orderLines, [laptop, levy])
})

test('rejects non-PDF, truncated and oversized input', () => {
  for (const input of ['hello', '%PDF-1.7', '%PDF-' + ' '.repeat(5242880) + '%%EOF']) {
    assert.equal(pdfInput.safeParse(Buffer.from(input).toString('base64')).success, false)
  }
  assert.equal(pdfInput.parse(data), data)
})

test('manual intake remains available without credentials', async () => {
  delete process.env.OPENAI_API_KEY
  assert.equal(intakeEnabled(), false)
  await assert.rejects(extractOffer(data, 'Buyer'), { code: 'SERVICE_UNAVAILABLE' })
})

test('masks contact details without changing German VAT IDs or totals', () => {
  for (const contact of ['+49 (0) 30 / 1234567', '030 1234-56', '(415) 555-1234', 'user+offer@example.org',
    'user @ example.org', 'info@example-\ncompany.de', 'Tel.: 089/1234']) {
    assert.equal(redact(contact), '[redacted]')
  }
  assert.equal(redact('1,00 \t00009'), '1,00 \t00009')
  assert.equal(redact('DE123456789 1.847,19 EUR'), 'DE123456789 1.847,19 EUR')
})

test('recovers only the VAT ID from a rasterized German letterhead', async () => {
  const letterhead = await PDFDocument.create()
  letterhead.addPage([600, 800]).drawText('USt-IdNr.: DE123456789   |   private@example.org', { x: 40, y: 45, size: 14 })
  const pdf = new PDFParse({ data: await letterhead.save() })
  try {
    const { pages } = await pdf.getScreenshot({ scale: 2 })
    const offer = await PDFDocument.create()
    const page = offer.addPage([600, 800])
    page.drawImage(await offer.embedPng(pages[0].data), { width: 600, height: 800 })
    page.drawText('Angebot 100 EUR', { x: 40, y: 600 })
    assert.equal(await readOffer(await offer.saveAsBase64()), 'Angebot 100 EUR\nUSt-IdNr.: DE123456789')
  } finally {
    await pdf.destroy()
  }
})

test('rejects documents without selectable text', async () => {
  const blank = await PDFDocument.create()
  blank.addPage()
  await assert.rejects(readOffer(await blank.saveAsBase64()), { code: 'BAD_REQUEST' })
})

test('LangChain sends a rebuilt PDF and parses partial offers without trusting unknown groups', async t => {
  process.env.OPENAI_API_KEY = 'test-only'
  const shipping = { description: 'Versandkosten', unitPrice: 215, quantity: null, unit: null, discount: null }
  const freight = { ...shipping, quantity: 2, unit: 'pallets' }
  const item = { ...shipping, description: 'Software' }
  const draft = {
    title: 'Software', vendorName: 'Studio', vendorVatId: null, currency: 'EUR',
    commodityGroupId: 999, taxRate: null, pricesIncludeTax: null, discount: null,
    quotedTotal: 2100, orderLines: [shipping, freight, item],
  }
  const original = await PDFDocument.create()
  original.setAuthor('private@example.org')
  original.addPage().drawText('Software 2100 EUR\nuser@example.org\nTel: +49 30 1234567')
  const raw = await original.saveAsBase64()
  const preview = await readOffer(raw)
  assert.doesNotMatch(preview, /@|1234567/)
  let fileData = ''
  let groupText = ''
  const prompts: string[] = []
  t.mock.method(globalThis, 'fetch', async (request: Request, init?: { body: string }) => {
    const body = JSON.parse(init?.body ?? await request.text())
    prompts.push(body.messages[0].content)
    const content = body.messages.at(-1).content
    if (typeof content === 'string') groupText = content
    else {
      assert.deepEqual(JSON.parse(body.messages[1].content), { buyer: 'Example Buyer' })
      fileData = content[0].file.file_data
    }
    return Response.json({ id: 'test', model: 'gpt-4.1-mini', choices: [
      { index: 0, finish_reason: 'stop', message: { role: 'assistant', content: JSON.stringify(draft) } },
    ] })
  })
  assert.deepEqual(await extractOffer(preview + '\nnew@example.com', 'Example Buyer'), {
    ...draft, commodityGroupId: null,
    orderLines: [{ ...shipping, quantity: 1, unit: 'service' }, freight, item],
  })
  const payload = fileData.split(',')[1]
  assert.notEqual(payload, raw)
  const pdf = new PDFParse({ data: Buffer.from(payload, 'base64') })
  const { text } = await pdf.getText()
  assert.match(text, /Software 2100 EUR/)
  assert.doesNotMatch(text, /@|1234567/)
  assert.equal((await PDFDocument.load(payload)).getAuthor(), undefined)
  await pdf.destroy()
  await extractOffer('Quote EUR\nBuyer VAT: DE123456789', 'Example Buyer')
  await extractOffer('St-Kz 24\nUmsatzsteuer 19 %', 'Example Buyer')
  await extractOffer('Supplier VAT: DE123456789', 'Example Buyer')
  assert.equal(prompts.length, 4)
  assert.doesNotMatch(prompts[0], /St-Kz/)
  assert.equal(prompts[1], prompts[0])
  assert.ok(prompts[2].startsWith(prompts[0]))
  assert.match(prompts[2], /St-Kz/)
  assert.equal(prompts[3], prompts[2])
  draft.commodityGroupId = 31
  assert.equal((await suggestGroup('Software user@example.org')).commodityGroupId, 31)
  assert.equal(groupText, 'Software [redacted]')
})

test('provider failures do not expose credentials', async t => {
  process.env.OPENAI_API_KEY = 'test-only'
  t.mock.method(globalThis, 'fetch', async () => { throw new Error('timeout test-only') })
  await assert.rejects(extractOffer(data, 'Buyer'), { message: 'Try again or enter details manually.' })
})

test('requires supplier VAT evidence and skips buyer labels and malformed German IDs', () => {
  const vat = 'DE123456789'
  assert.equal(supportedVatId(vat, 'USt.-ID: DE123456789'), vat)
  assert.equal(supportedVatId(vat, 'Customer VAT: DE123456789'), null)
  assert.equal(supportedVatId(vat, 'VAT DE1234567890'), null)
  assert.equal(supportedVatId('DE1234', 'DE1234'), null)
  assert.equal(supportedVatId(vat, 'No VAT shown'), null)
})
