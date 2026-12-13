// Match contact details before wrapping text into a new PDF. Keep prices and prefixed VAT IDs.
export function redact(text: string) {
  return text.normalize('NFKC')
    // Keep tabs and line breaks for table columns while stripping hidden control characters.
    // oxlint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, ' ')
    .replace(/(@[^\s]*[.-])\n\s*/g, '$1')
    .replace(/[^\s@]{0,256}\s{0,8}@\s{0,8}[^\s@]{0,256}/g, '[redacted]')
    .replace(/\b(?:tel(?:ephon[e]?|efon)?|phone|mobile?|fax|handy)\.?[ :\t]*[+\d(][\d ()\t/.-]*/gi, '[redacted]')
    .replace(/(?:\+\s*|\(|(?<!\d[,.])\b)(?:\d[ ()./-]*){6,14}\d(?!\d)/g, value => {
      if (/^\d{1,3}(?:[.,]\d{3})+[.,]\d{2}$/.test(value)) return value
      return '[redacted]'
    }).trim()
}
