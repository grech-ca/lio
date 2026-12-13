// Render the same calendar day on the server and in every browser.
const timeZone = 'Europe/Berlin'
export const requestDate = new Intl.DateTimeFormat('en-GB', { timeZone, dateStyle: 'medium' })
export const requestDateTime = new Intl.DateTimeFormat('en-GB', { timeZone, dateStyle: 'medium', timeStyle: 'short' })
export const exactRequestDate = new Intl.DateTimeFormat('en-GB', { timeZone, dateStyle: 'long', timeStyle: 'long' })
