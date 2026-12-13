import { initTRPC, TRPCError } from '@trpc/server'
import type { FetchCreateContextFnOptions } from '@trpc/server/adapters/fetch'
import { APIError } from 'better-auth/api'
import { and, desc, eq, inArray } from 'drizzle-orm'
import { alias } from 'drizzle-orm/pg-core'
import { z } from 'zod'
import { calculatePricing, previewLineTotal, requestSchema } from '../pricing'
import { transitions } from '../requestStatus'
import { eventSchema, reviewRequest, submitRequest } from './requests'
import { auth } from './auth'
import { db } from './db'
import { commodityGroups, memberships, requestHistory, requests, users } from './schema'

export async function createContext({ req, resHeaders }: Pick<FetchCreateContextFnOptions, 'req' | 'resHeaders'>) {
  resHeaders.set('Cache-Control', 'no-store')
  const headers = req.headers
  function forwardCookies(response: Headers) {
    for (const cookie of response.getSetCookie()) resHeaders.append('Set-Cookie', cookie)
  }
  const { response, headers: cookies } = await auth.api.getSession({ headers, returnHeaders: true })
  forwardCookies(cookies)
  const members = response
    ? await db.select().from(memberships).where(eq(memberships.userId, response.user.id))
    : []
  return { headers, forwardCookies, user: response?.user, members }
}

const t = initTRPC.context<typeof createContext>().create()

const memberProcedure = t.procedure.use(({ ctx, next }) => {
  if (!ctx.user) throw new TRPCError({ code: 'UNAUTHORIZED' })
  // Until organization selection exists, require one unambiguous membership.
  if (ctx.members.length !== 1) throw new TRPCError({ code: 'FORBIDDEN' })
  return next({ ctx: { member: ctx.members[0] } })
})

type Member = typeof memberships.$inferSelect

function visibleRequests(member: Member) {
  return and(
    eq(requests.organizationId, member.organizationId),
    member.role === 'employee' ? eq(requests.requesterId, member.id) : undefined,
  )
}

async function requestDetails(member: Member, id: string) {
  const reviewer = alias(users, 'reviewer')
  const actor = alias(memberships, 'actor')
  const [row] = await db.select({
    request: requests, group: commodityGroups.name, requester: users.fullName,
    reviewer: reviewer.fullName, comment: requestHistory.comment,
  }).from(requests)
    .innerJoin(commodityGroups, eq(commodityGroups.id, requests.commodityGroupId))
    .innerJoin(memberships, eq(memberships.id, requests.requesterId))
    .innerJoin(users, eq(users.id, memberships.userId))
    // The trigger stamps the request with the exact time of its status event.
    .leftJoin(requestHistory, and(eq(requestHistory.requestId, requests.id),
      eq(requestHistory.createdAt, requests.updatedAt), eq(requestHistory.newStatus, requests.status)))
    .leftJoin(actor, eq(actor.id, requestHistory.actorId))
    .leftJoin(reviewer, eq(reviewer.id, actor.userId))
    .where(and(visibleRequests(member), eq(requests.id, id)))
  if (!row) throw new TRPCError({ code: 'NOT_FOUND' })
  const r = row.request
  const prices = { orderLines: r.orderLines, taxRate: Number(r.taxRate), pricesIncludeTax: r.pricesIncludeTax, currency: r.currency }
  const amounts = calculatePricing({ ...prices, discount: r.discount ?? undefined })
  return {
    id, title: r.title, vendorName: r.vendorName, vendorVatId: r.vendorVatId, group: row.group,
    notes: r.notes, currency: r.currency, taxRate: prices.taxRate, pricesIncludeTax: r.pricesIncludeTax,
    items: r.orderLines.map((line, i) => ({
      ...line, total: amounts.lineTotals[i],
      original: line.discount ? previewLineTotal({ ...line, discount: undefined }) : undefined,
    })),
    subtotal: amounts.subtotal, tax: amounts.tax, total: amounts.totalCost,
    original: r.discount ? calculatePricing(prices).totalCost : undefined,
    requester: row.requester, status: r.status, updatedAt: r.updatedAt.toISOString(),
    reviewer: r.status === 'open' ? null : row.reviewer,
    rejectionReason: r.status === 'rejected' ? row.comment : null,
    canReview: member.role === 'procurement_manager' && member.id !== r.requesterId &&
      transitions[r.status].length > 0,
  }
}

export const appRouter = t.router({
  signIn: t.procedure.input(z.strictObject({
    username: z.string().trim().min(1).max(30),
    password: z.string().min(1).max(128),
  })).mutation(async ({ ctx, input }) => {
    try {
      const result = await auth.api.signInUsername({
        headers: ctx.headers, body: input, returnHeaders: true,
      })
      ctx.forwardCookies(result.headers)
    } catch (error) {
      if (error instanceof APIError && [401, 422].includes(error.statusCode)) {
        throw new TRPCError({ code: 'UNAUTHORIZED', message: 'Check your username and password.' })
      }
      throw error
    }
  }),
  signOut: t.procedure.mutation(async ({ ctx }) => {
    const result = await auth.api.signOut({ headers: ctx.headers, returnHeaders: true })
    ctx.forwardCookies(result.headers)
  }),
  session: t.procedure.query(({ ctx }) => ctx.user ? {
    name: ctx.user.name,
    role: ctx.members.length === 1 ? ctx.members[0].role : null,
  } : null),
  requestOptions: memberProcedure.query(async () => {
    const groups = await db.select({ id: commodityGroups.id, name: commodityGroups.name })
      .from(commodityGroups).orderBy(commodityGroups.name)
    return { groups, currencies: Intl.supportedValuesOf('currency') }
  }),
  submitRequest: memberProcedure.input(requestSchema).mutation(async ({ ctx, input }) => {
    const group = await db.$count(commodityGroups, eq(commodityGroups.id, input.commodityGroupId))
    if (!group) throw new TRPCError({ code: 'BAD_REQUEST', message: 'Select an available commodity group.' })
    const { id } = await submitRequest(ctx.member.id, input)
    return { id }
  }),
  requestStatuses: memberProcedure.input(z.array(z.uuid()).min(1).max(20)).query(({ ctx, input }) =>
    db.select({ id: requests.id, status: requests.status, updatedAt: requests.updatedAt }).from(requests)
      .where(and(visibleRequests(ctx.member), inArray(requests.id, input)))),
  requestDetails: memberProcedure.input(z.uuid()).query(({ ctx, input }) => requestDetails(ctx.member, input)),
  changeStatus: memberProcedure.input(eventSchema).mutation(async ({ ctx: { member }, input }) => {
    if (member.role !== 'procurement_manager') throw new TRPCError({ code: 'FORBIDDEN' })
    const [current] = await db.select({ requesterId: requests.requesterId, status: requests.status })
      .from(requests).where(and(visibleRequests(member), eq(requests.id, input.requestId)))
    if (!current) throw new TRPCError({ code: 'NOT_FOUND' })
    if (current.requesterId === member.id) throw new TRPCError({ code: 'FORBIDDEN' })
    if (current.status !== input.previousStatus) throw new TRPCError({ code: 'CONFLICT' })
    if (!transitions[current.status].includes(input.newStatus)) throw new TRPCError({ code: 'BAD_REQUEST' })
    await reviewRequest(member.id, input)
  }),
  listRequests: memberProcedure.query(({ ctx: { member } }) => {
    return db.select({
      id: requests.id,
      title: requests.title,
      createdAt: requests.createdAt,
      updatedAt: requests.updatedAt,
      totalCost: requests.totalCost,
      currency: requests.currency,
      requester: users.fullName,
      status: requests.status,
    }).from(requests)
      .innerJoin(memberships, eq(memberships.id, requests.requesterId))
      .innerJoin(users, eq(users.id, memberships.userId))
      .where(visibleRequests(member))
      .orderBy(desc(requests.createdAt), requests.id)
  }),
})

export type AppRouter = typeof appRouter
