import { useMutation } from '@tanstack/react-query'
import { browserQueries } from '../requestQueries'
import { createFileRoute } from '@tanstack/react-router'
import { createIsomorphicFn } from '@tanstack/react-start'
import { RequestPage } from '../components/RequestPage'
import { RequestForm } from '../components/RequestForm'
import { routeCaller } from '../server/routeCaller'
import { trpc } from '../trpc'

const getOptions = createIsomorphicFn()
  .server(async () => (await routeCaller()).requestOptions())
  .client(() => browserQueries.fetchQuery({ queryKey: ['requestOptions'], queryFn: () => trpc.requestOptions.query() }))

export const Route = createFileRoute('/_private/requests/new')({
  loader: ({ context }) => context.session?.role ? getOptions() : null,
  gcTime: 0,
  component: NewRequest,
  errorComponent: () => <p role="alert" className="p-12 text-center">Could not load the form. Reload the page to try again.</p>,
})

function NewRequest() {
  const options = Route.useLoaderData()
  const submit = useMutation({
    mutationFn: (input: Parameters<typeof trpc.submitRequest.mutate>[0]) => trpc.submitRequest.mutate(input),
  })
  const navigate = Route.useNavigate()
  return (
    <RequestPage>
      {options ? (
        <RequestForm {...options} onSubmit={async input => {
          const saved = await submit.mutateAsync(input)
          await navigate({ to: '/', replace: true })
          return saved
        }} />
      ) : (
        <p>Contact your administrator to check your membership.</p>
      )}
    </RequestPage>
  )
}
