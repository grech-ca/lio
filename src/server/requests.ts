import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { calculatePricing, requestSchema } from '../pricing'
import { db } from './db'
import { memberships, requestHistory, requests, requestStatus } from './schema'

// The caller supplies the authenticated membership separately from the form.
export async function submitRequest(memberId: string, input: unknown) {
  const { title, vendorName, vendorVatId, commodityGroupId, notes, ...pricing } = requestSchema.parse(input)
  const { totalCost } = calculatePricing(pricing)
  const [member] = await db.select().from(memberships).where(eq(memberships.id, memberId))
  if (!member) throw new Error('Membership required')
  const [request] = await db.insert(requests).values({
    title, vendorName, vendorVatId, commodityGroupId, notes, ...pricing,
    organizationId: member.organizationId,
    departmentId: member.departmentId,
    requesterId: member.id,
    taxRate: pricing.taxRate.toFixed(2),
    quotedTotal: pricing.quotedTotal?.toFixed(2),
    totalCost,
  }).returning()
  return request
}

const status = z.enum(requestStatus.enumValues)
const eventSchema = z.strictObject({
  requestId: z.uuid(),
  previousStatus: status,
  newStatus: status,
  comment: z.string().trim().optional(),
}).refine(event => event.newStatus !== 'rejected' || !!event.comment, {
  path: ['comment'], message: 'Explain why the request was rejected',
})

// The history trigger checks the reviewer and previous state and updates the request atomically.
export async function reviewRequest(memberId: string, input: unknown) {
  const event = eventSchema.parse(input)
  const [record] = await db.insert(requestHistory).values({ ...event, actorId: memberId }).returning()
  return record
}
