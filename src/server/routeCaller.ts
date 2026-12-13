import { appendResponseHeader, getRequest, setResponseHeader } from '@tanstack/react-start/server'
import { appRouter, createContext } from './trpc'

// The private layout and its child loader share one session check per HTTP request.
const callers = new WeakMap<Request, ReturnType<typeof appRouter.createCaller>>()

export async function routeCaller() {
  const req = getRequest()
  const existing = callers.get(req)
  if (existing) return existing

  setResponseHeader('Cache-Control', 'private, no-store')
  const resHeaders = new Headers()
  const ctx = await createContext({ req, resHeaders })
  for (const cookie of resHeaders.getSetCookie()) appendResponseHeader('Set-Cookie', cookie)
  const caller = appRouter.createCaller(ctx)
  callers.set(req, caller)
  return caller
}
