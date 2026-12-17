import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { browserQueries, detailQuery, useStatusPoll } from '../requestQueries'
import { statusGroup, type Status } from '../requestStatus'
import { createFileRoute } from '@tanstack/react-router'
import { createIsomorphicFn } from '@tanstack/react-start'
import { RequestDetails } from '../components/RequestDetails'
import { RequestPage } from '../components/RequestPage'
import { routeCaller } from '../server/routeCaller'
import { trpc } from '../trpc'

const getDetails = createIsomorphicFn()
  .server(async (id: string) => (await routeCaller()).requestDetails(id))
  .client((id: string) => browserQueries.fetchQuery({ ...detailQuery(id), staleTime: 0 }))

export const Route = createFileRoute('/_private/orders/$orderId')({
  loader: ({ params, context }) => context.session?.role ? getDetails(params.orderId) : null,
  gcTime: 0,
  component: Order,
  errorComponent: Unavailable,
})

function Unavailable() {
  return <RequestPage wide><p role="alert">Could not load this request. Check the link and your access, then try again.</p></RequestPage>
}

function Order() {
  const initial = Route.useLoaderData()
  const { orderId } = Route.useParams()
  const client = useQueryClient()
  const { data: request } = useQuery({ ...detailQuery(orderId), initialData: initial ?? undefined, enabled: !!initial })
  const change = useMutation({
    mutationFn: (newStatus: Status) => trpc.changeStatus.mutate({
      requestId: orderId, previousStatus: request!.status, newStatus,
    }),
    onSettled: () => client.invalidateQueries({ queryKey: detailQuery(orderId).queryKey }),
  })
  const pending = request && statusGroup[request.status] === 'pending'
  const [update] = useStatusPoll(pending && !change.isPending ? [orderId] : []).statuses
  useEffect(() => {
    if (update && request && (update.updatedAt > request.updatedAt || update.status !== request.status)) {
      void client.invalidateQueries({ queryKey: detailQuery(orderId).queryKey })
    }
  }, [client, orderId, update, request])

  if (!request) return <Unavailable />
  return (
    <RequestPage wide>
      <RequestDetails request={request} onChangeStatus={change.mutateAsync} />
    </RequestPage>
  )
}
