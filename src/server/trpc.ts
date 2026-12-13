import { initTRPC, TRPCError } from '@trpc/server'
import type { FetchCreateContextFnOptions } from '@trpc/server/adapters/fetch'
import { APIError } from 'better-auth/api'
import { and, eq } from 'drizzle-orm'
import { z } from 'zod'
import { auth } from './auth'
import { db } from './db'
import { memberships, requests } from './schema'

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
  requestCount: t.procedure.query(({ ctx }) => {
    if (!ctx.user) throw new TRPCError({ code: 'UNAUTHORIZED' })
    // Until organization selection exists, require one unambiguous membership.
    if (ctx.members.length !== 1) throw new TRPCError({ code: 'FORBIDDEN' })
    const member = ctx.members[0]
    return db.$count(requests, and(
      eq(requests.organizationId, member.organizationId),
      member.role === 'employee' ? eq(requests.requesterId, member.id) : undefined,
    ))
  }),
})

export type AppRouter = typeof appRouter
