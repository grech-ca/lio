import { createRequire } from 'node:module'
import { TRPCError } from '@trpc/server'
import { PDFParse } from 'pdf-parse'
import { redact } from '../redact'

// Some suppliers print the footer on a full-page background image.
async function footerVatId(pdf: PDFParse) {
  const { pages } = await pdf.getImage({ partial: [1], imageThreshold: 800, imageDataUrl: false })
  const image = pages[0]?.images.find(({ width, height }) => height > width && width * height <= 12_000_000)
  if (!image) return
  const { createWorker } = await import('tesseract.js')
  const { langPath } = createRequire(import.meta.url)('@tesseract.js-data/deu')
  const worker = await createWorker('deu', 1, { langPath, cacheMethod: 'none' })
  try {
    const top = Math.floor(image.height * 0.85)
    const { data } = await worker.recognize(Buffer.from(image.data), {
      rectangle: { left: 0, top, width: image.width, height: image.height - top },
    })
    return data.text.match(/\bUSt[.\s-]*Id(?:Nr)?[.:\s]*(DE\d{9})\b/i)?.[1].toUpperCase()
  } finally {
    await worker.terminate()
  }
}

export async function readOffer(data: string) {
  const pdf = new PDFParse({ data: Buffer.from(data, 'base64') })
  try {
    const { total } = await pdf.getInfo()
    if (total > 10) throw new Error()
    const { pages } = await pdf.getText()
    const preview = redact(pages.map(page => page.text).join('\n'))
    if (!preview || preview.length > 50000) throw new Error()
    if (!/\bDE\d{9}\b/i.test(preview) && /\b(?:Angebot|USt|MwSt|Umsatzsteuer)\b/i.test(preview)) {
      const vatId = await footerVatId(pdf).catch(() => undefined)
      const footer = vatId ? '\nUSt-IdNr.: ' + vatId : ''
      if (preview.length + footer.length <= 50000) return preview + footer
    }
    return preview
  } catch {
    throw new TRPCError({ code: 'BAD_REQUEST', message: 'Choose a PDF with selectable text and up to 10 pages.' })
  } finally {
    await pdf.destroy()
  }
}

// Start from a blank document so source objects, hidden layers and images cannot be copied.
export async function prepareOffer(text: string) {
  const { PDFDocument, StandardFonts } = await import('pdf-lib')
  const document = await PDFDocument.create()
  const font = await document.embedFont(StandardFonts.Courier)
  const supported = new Set(font.getCharacterSet())
  const clean = Array.from(redact(text).replace(/\t/g, '    '), char =>
    char === '\n' || supported.has(char.codePointAt(0)!) ? char : '?').join('')
  const lines = clean.split('\n').flatMap(line => line.match(/.{1,96}/gu) ?? [''])
  if (lines.length > 1200) throw new TRPCError({ code: 'BAD_REQUEST', message: 'Offer too long.' })
  for (let i = 0; i < lines.length; i += 60) {
    const page = document.addPage([612, 792])
    page.drawText(lines.slice(i, i + 60).join('\n'), { x: 18, y: 765, font, size: 10, lineHeight: 12 })
  }
  return document.saveAsBase64()
}
