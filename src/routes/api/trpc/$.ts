import { createFileRoute } from '@tanstack/react-router'
import { fetchRequestHandler } from '@trpc/server/adapters/fetch'
import { appRouter } from '../../../server/trpc'

function handler({ request }: { request: Request }) {
  return fetchRequestHandler({ endpoint: '/api/trpc', req: request, router: appRouter })
}

export const Route = createFileRoute('/api/trpc/$')({
  server: { handlers: { GET: handler, POST: handler } },
})
