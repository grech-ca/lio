import { and, eq } from 'drizzle-orm'
import { TRPCError } from '@trpc/server'
import { z } from 'zod'
import { calculatePricing, requestSchema } from '../pricing'
import { db } from './db'
import { memberships, requestHistory, requests, requestStatus } from './schema'

type Member = typeof memberships.$inferSelect

export async function createDraft(member: Member) {
  const [draft] = await db.insert(requests).values({
    organizationId: member.organizationId, departmentId: member.departmentId, requesterId: member.id,
    title: '', vendorName: '', vendorVatId: '', orderLines: [], taxRate: '0',
  }).returning({ id: requests.id })
  return draft
}

export async function submitRequest(member: Member, draft: { id: string; revision: number }, input: unknown) {
  const { title, vendorName, vendorVatId, commodityGroupId, notes, ...pricing } = requestSchema.parse(input)
  const { totalCost } = calculatePricing(pricing)
  return db.transaction(async tx => {
    const [row] = await tx.select().from(requests)
      .where(and(eq(requests.id, draft.id), eq(requests.requesterId, member.id))).for('update')
    if (!row) throw new TRPCError({ code: 'NOT_FOUND' })
    if (row.status !== 'draft') return row
    if (row.revision !== draft.revision) throw new TRPCError({ code: 'CONFLICT' })
    await tx.update(requests).set({
      title, vendorName, vendorVatId, commodityGroupId, notes, ...pricing, draftData: null,
      departmentId: member.departmentId,
      taxRate: pricing.taxRate.toFixed(2),
      quotedTotal: pricing.quotedTotal?.toFixed(2),
      totalCost,
    }).where(eq(requests.id, row.id))
    // The trigger checks authorship and opens this same request atomically.
    await tx.insert(requestHistory).values({
      requestId: row.id, actorId: member.id, previousStatus: 'draft', newStatus: 'open',
    })
    const [saved] = await tx.select().from(requests).where(eq(requests.id, row.id))
    return saved
  })
}

const status = z.enum(requestStatus.enumValues)
export const eventSchema = z.strictObject({
  requestId: z.uuid(),
  previousStatus: status,
  newStatus: status,
  comment: z.string().trim().optional(),
})

// The history trigger checks the reviewer and previous state and updates the request atomically.
export async function reviewRequest(memberId: string, input: unknown) {
  const event = eventSchema.parse(input)
  const [record] = await db.insert(requestHistory).values({ ...event, actorId: memberId }).returning()
  return record
}
