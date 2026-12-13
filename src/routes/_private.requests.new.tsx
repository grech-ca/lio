import { useCallback, useEffect, useRef, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { createIsomorphicFn } from '@tanstack/react-start'
import { z } from 'zod'
import type { Draft } from '../draft'
import { RequestPage } from '../components/RequestPage'
import { RequestForm } from '../components/RequestForm'
import { routeCaller } from '../server/routeCaller'
import { trpc } from '../trpc'

const load = createIsomorphicFn()
  .server(async (id: string) => {
    const caller = await routeCaller()
    return { ...await caller.requestOptions(), draft: await caller.draft(id), job: await caller.offerJob(id) }
  })
  .client(async (id: string) => {
    const [options, draft, job] = await Promise.all([
      trpc.requestOptions.query(), trpc.draft.query(id), trpc.offerJob.query(id),
    ])
    return { ...options, draft, job }
  })

export const Route = createFileRoute('/_private/requests/new')({
  validateSearch: z.object({ draft: z.uuid().optional() }),
  loaderDeps: ({ search }) => ({ id: search.draft }),
  loader: ({ context, deps }) => context.session?.role && deps.id ? load(deps.id) : null,
  gcTime: 0,
  component: NewRequest,
  errorComponent: () => <p role="alert" className="p-12 text-center">Could not load this draft. <a href="/">Return to requests</a></p>,
})

function NewRequest() {
  const options = Route.useLoaderData()
  const { session } = Route.useRouteContext()
  const creating = useRef(false)
  const [error, setError] = useState(false)
  useEffect(() => {
    if (options || !session?.role || creating.current) return
    creating.current = true
    trpc.createDraft.mutate().then(({ id }) => window.location.replace('/requests/new?draft=' + id))
      .catch(() => setError(true))
  }, [options, session])
  if (!options) return <RequestPage>{error || !session?.role ? 'Could not create a draft. Check your access and reload.' : 'Creating draft…'}</RequestPage>
  return <Editor key={options.draft.id} {...options} />
}

function Editor({ draft, job, ...options }: Awaited<ReturnType<typeof load>>) {
  const { id } = draft
  const navigate = Route.useNavigate()
  const getJob = useCallback(() => trpc.offerJob.query(id), [id])
  const [status, setStatus] = useState('Draft saved')
  const revision = useRef(draft.revision)
  const queued = useRef<Draft | null>(null)
  const saving = useRef<Promise<void> | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  async function flush() {
    clearTimeout(timer.current)
    timer.current = undefined
    if (saving.current) return saving.current
    saving.current = (async () => {
      while (queued.current && !timer.current) {
        const data = queued.current
        const saved = await trpc.saveDraft.mutate({ id, data, revision: revision.current })
        revision.current = saved.revision
        if (queued.current === data) queued.current = null
      }
      if (!queued.current) setStatus('Draft saved')
    })()
    try {
      await saving.current
    } catch (error) {
      setStatus('Draft not saved. Check your connection or whether this draft changed in another tab.')
      throw error
    } finally {
      saving.current = null
    }
  }

  function edit(data: Draft) {
    queued.current = data
    setStatus('Saving draft…')
    clearTimeout(timer.current)
    timer.current = setTimeout(() => void flush().catch(() => {}), 1000)
  }

  useEffect(() => {
    function warn(event: BeforeUnloadEvent) {
      if (!queued.current) return
      event.preventDefault()
      event.returnValue = true
    }
    window.addEventListener('beforeunload', warn)
    return () => {
      window.removeEventListener('beforeunload', warn)
      clearTimeout(timer.current)
    }
  }, [])

  return (
    <RequestPage beforeBack={flush}>
      <RequestForm {...options} initial={draft.data} initialJob={job} onEdit={edit} saveStatus={status}
        getJob={getJob}
        suggestGroup={items => trpc.suggestGroup.mutate(items)}
        uploadOffer={async (pdf, filename) => {
          await flush()
          return trpc.uploadOffer.mutate({ id, pdf, filename })
        }}
        onSubmit={async request => {
          await flush()
          const saved = await trpc.submitRequest.mutate({ id, revision: revision.current, request })
          await navigate({ to: '/', replace: true })
          return saved
        }} />
    </RequestPage>
  )
}
