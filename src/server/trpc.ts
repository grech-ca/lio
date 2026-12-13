import { initTRPC } from '@trpc/server'
import { db } from './db'
import { requests } from './schema'

const t = initTRPC.create()

export const appRouter = t.router({
  requestCount: t.procedure.query(() => db.$count(requests)),
})

export type AppRouter = typeof appRouter
