import { QueryClient, QueryClientProvider, useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { browserQueries } from '../requestQueries'
import { createFileRoute, Outlet, useRouter } from '@tanstack/react-router'
import { createIsomorphicFn } from '@tanstack/react-start'
import { TRPCClientError } from '@trpc/client'
import { Toaster } from 'sonner'
import { SignIn } from '../components/SignIn'
import { Topbar } from '../components/Topbar'
import { routeCaller } from '../server/routeCaller'
import { trpc } from '../trpc'

const getSession = createIsomorphicFn()
  .server(async () => (await routeCaller()).session())
  .client(() => browserQueries.fetchQuery({ queryKey: ['session'], queryFn: () => trpc.session.query() }))

export const Route = createFileRoute('/_private')({
  beforeLoad: async () => ({ session: await getSession() }),
  gcTime: 0,
  component: PrivateLayout,
  errorComponent: () => (
    <p role="alert" className="p-12 text-center">Could not check your session. Reload the page to try again.</p>
  ),
})

function PrivateLayout() {
  const [client] = useState(() => typeof window === 'undefined' ? new QueryClient() : browserQueries)
  return <QueryClientProvider client={client}><Session /></QueryClientProvider>
}

function Session() {
  const signIn = useMutation({ mutationFn: (credentials: Parameters<typeof trpc.signIn.mutate>[0]) => trpc.signIn.mutate(credentials) })
  const signOut = useMutation({ mutationFn: () => trpc.signOut.mutate() })
  const { session } = Route.useRouteContext()
  const router = useRouter()

  if (!session) return (
    <main className="grid min-h-svh place-items-center px-6 py-16">
      <SignIn onSignIn={async credentials => {
        try {
          await signIn.mutateAsync(credentials)
          browserQueries.clear()
          await router.invalidate({ sync: true })
          if (!router.state.matches.some(match => match.routeId === Route.id && match.context.session)) {
            return 'Enable cookies and try again.'
          }
        } catch (error) {
          if (error instanceof TRPCClientError && error.data?.code === 'UNAUTHORIZED') {
            return 'Check your username and password and try again.'
          }
          throw error
        }
      }} />
    </main>
  )

  return (
    <>
      <Topbar {...session} onSignOut={() => signOut.mutateAsync()} onSignedOut={async () => {
        browserQueries.clear()
        await router.invalidate({ sync: true })
      }} />
      <Outlet />
      <Toaster position="top-right" offset={24} mobileOffset={16} />
    </>
  )
}
