import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { browserQueries, listQuery, useStatusPoll } from '../requestQueries'
import { createFileRoute } from '@tanstack/react-router'
import { createIsomorphicFn } from '@tanstack/react-start'
import { trpc } from '../trpc'
import { Button } from '../components/Button'
import { RequestsTable } from '../components/RequestsTable'
import { routeCaller } from '../server/routeCaller'

const listRequests = createIsomorphicFn()
  .server(async () => {
    const rows = await (await routeCaller()).listRequests()
    return rows.map(row => ({
      ...row, createdAt: row.createdAt.toISOString(), updatedAt: row.updatedAt.toISOString(),
    }))
  })
  .client(() => browserQueries.fetchQuery({ ...listQuery, staleTime: 0 }))

export const Route = createFileRoute('/_private/')({
  loader: ({ context }) => context.session?.role ? listRequests().catch(() => null) : null,
  gcTime: 0,
  component: Home,
})

function Home() {
  const { session } = Route.useRouteContext()
  const initial = Route.useLoaderData()
  const client = useQueryClient()
  const { data: requests } = useQuery({ ...listQuery, initialData: initial ?? undefined, enabled: !!initial })
  const create = useMutation({
    mutationFn: () => trpc.createDraft.mutate(),
    onSuccess: ({ id }) => window.location.assign('/requests/new?draft=' + id),
  })
  const [visible, setVisible] = useState<string[]>([])
  const poll = useStatusPoll(visible, !!initial)
  useEffect(() => {
    if (poll.total !== null && poll.total !== requests?.length) {
      void client.invalidateQueries({ queryKey: listQuery.queryKey })
    }
    if (!poll.statuses.length) return
    // Status and updatedAt are the only mutable fields of a submitted row.
    client.setQueryData<typeof requests>(listQuery.queryKey, rows => rows?.map(row => {
      const update = poll.statuses.find(item => item.id === row.id)
      return update && update.updatedAt >= row.updatedAt ? { ...row, ...update } : row
    }))
  }, [client, poll, requests?.length])

  return (
    <main className="px-page py-12">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-semibold tracking-[-0.04em] sm:text-5xl">Requests</h1>
        {session?.role && (
          <Button className="gap-1.5 px-3 sm:px-4"
            disabled={create.isPending || create.isSuccess} onClick={() => create.mutate()}>
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M10 3v14M3 10h14" />
            </svg>
            Create request
          </Button>
        )}
      </div>
      {create.isError && <p role="alert">Could not create a draft. Check your connection and try again.</p>}
      {!session?.role ? (
        <p>Contact your administrator to check your membership.</p>
      ) : requests ? (
        <RequestsTable requests={requests} onVisible={setVisible} />
      ) : (
        <p role="alert">Could not load requests. Reload the page to try again.</p>
      )}
    </main>
  )
}
