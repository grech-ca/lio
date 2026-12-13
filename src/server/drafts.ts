import { TRPCError } from '@trpc/server'
import { and, desc, eq, inArray, lt, or, sql } from 'drizzle-orm'
import { db } from './db'
import { extractOffer, intakeEnabled } from './intake'
import { aiRequests, organizations, requests } from './schema'

export function ownedDraft(memberId: string, id: string) {
  return and(eq(requests.id, id), eq(requests.requesterId, memberId), eq(requests.status, 'draft'))
}

export async function getDraft(memberId: string, id: string) {
  const [draft] = await db.select({ id: requests.id, data: requests.draftData, revision: requests.revision })
    .from(requests).where(ownedDraft(memberId, id))
  if (!draft) throw new TRPCError({ code: 'NOT_FOUND' })
  return draft
}

export async function latestJob(memberId: string, id: string) {
  const [job] = await db.select({
    id: aiRequests.id, filename: aiRequests.filename, status: aiRequests.status, result: aiRequests.result,
  }).from(aiRequests).innerJoin(requests, eq(requests.id, aiRequests.requestId))
    .where(ownedDraft(memberId, id)).orderBy(desc(aiRequests.createdAt)).limit(1)
  return job ?? null
}

export async function uploadOffer(memberId: string, input: { id: string; filename: string; pdf: string }) {
  await getDraft(memberId, input.id)
  const { readOffer } = await import('./readOffer')
  const maskedText = await readOffer(input.pdf)
  const enabled = intakeEnabled()
  await db.transaction(async tx => {
    const [draft] = await tx.select({ id: requests.id }).from(requests)
      .where(ownedDraft(memberId, input.id)).for('update')
    if (!draft) throw new TRPCError({ code: 'NOT_FOUND' })
    const active = await tx.$count(aiRequests, and(eq(aiRequests.requestId, input.id),
      inArray(aiRequests.status, ['queued', 'processing'])))
    if (active) throw new TRPCError({ code: 'CONFLICT' })
    await tx.insert(aiRequests).values({
      requestId: input.id, filename: input.filename, status: enabled ? 'queued' : 'unavailable',
      maskedText: enabled ? maskedText : null,
    })
  })
  if (enabled) void wakeWorker()
  return latestJob(memberId, input.id)
}

// Claim under a short lock. A crashed worker's lease expires without holding a DB connection.
export async function processNext(analyze = extractOffer) {
  const job = await db.transaction(async tx => {
    const [next] = await tx.select({
      id: aiRequests.id, attempts: aiRequests.attempts, buyer: organizations.name,
    }).from(aiRequests)
      .innerJoin(requests, eq(requests.id, aiRequests.requestId))
      .innerJoin(organizations, eq(organizations.id, requests.organizationId))
      .where(or(
        eq(aiRequests.status, 'queued'),
        and(eq(aiRequests.status, 'processing'), lt(aiRequests.updatedAt, sql`now() - interval '2 minutes'`)),
      )).orderBy(aiRequests.createdAt).limit(1).for('update', { skipLocked: true, of: aiRequests })
    if (!next) return
    const [claimed] = await tx.update(aiRequests).set({ status: 'processing', attempts: next.attempts + 1 })
      .where(eq(aiRequests.id, next.id)).returning()
    return { ...claimed, buyer: next.buyer }
  })
  if (!job) return false
  const result = job.maskedText && job.attempts <= 3 ? await analyze(job.maskedText, job.buyer).catch(() => null) : null
  await db.update(aiRequests).set({ status: result ? 'ready' : 'failed', result, maskedText: null })
    .where(and(eq(aiRequests.id, job.id), eq(aiRequests.attempts, job.attempts)))
  return true
}

let running = false
async function wakeWorker() {
  if (running || !intakeEnabled()) return
  running = true
  try {
    while (await processNext()) { /* drain pending jobs */ }
  } catch {
    console.error('Could not process the offer queue. Will retry.')
  } finally {
    running = false
  }
}

const recovery = setInterval(wakeWorker, 15000)
recovery.unref()
if (import.meta.hot) import.meta.hot.dispose(() => clearInterval(recovery))
