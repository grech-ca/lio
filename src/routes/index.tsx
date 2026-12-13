import { createFileRoute } from '@tanstack/react-router'
import { TRPCClientError } from '@trpc/client'
import { useEffect, useState } from 'react'
import { Button } from '../components/Button'
import { SignIn } from '../components/SignIn'
import { Topbar } from '../components/Topbar'
import { trpc } from '../trpc'

export const Route = createFileRoute('/')({ component: Home })

type Session = Awaited<ReturnType<typeof trpc.session.query>>

function Home() {
  const [session, setSession] = useState<Session>()
  const [message, setMessage] = useState('')
  const [pending, setPending] = useState<'count' | 'out'>()

  useEffect(() => {
    trpc.session.query().then(setSession).catch(() => {
      setMessage('Could not check your session. Reload the page to try again.')
    })
  }, [])

  async function run(action: 'count' | 'out') {
    setPending(action)
    setMessage('')
    try {
      if (action === 'out') {
        await trpc.signOut.mutate()
        setSession(null)
      } else {
        const count = await trpc.requestCount.query()
        setMessage(count === 0 ? 'No requests yet.' : count === 1 ? '1 request on file.' : `${count} requests on file.`)
      }
    } catch (error) {
      if (error instanceof TRPCClientError && error.data?.code === 'UNAUTHORIZED') {
        setSession(null)
      } else {
        if (action === 'out') throw error
        setMessage('Could not load requests. Try again.')
      }
    } finally {
      setPending(undefined)
    }
  }

  return (
    <div className="flex min-h-svh flex-col">
      {session && <Topbar {...session} disabled={pending === 'count'} onSignOut={() => run('out')} />}
      <main className="grid flex-1 place-items-center px-6 py-16">
        {session === undefined ? (
          <p role="status">{message || 'Checking session…'}</p>
        ) : !session ? (
          <SignIn onSignIn={async credentials => {
            try {
              await trpc.signIn.mutate(credentials)
              const user = await trpc.session.query()
              if (!user) return 'Enable cookies and try again.'
              setMessage('')
              setSession(user)
            } catch (error) {
              if (error instanceof TRPCClientError && error.data?.code === 'UNAUTHORIZED') {
                return 'Check your username and password and try again.'
              }
              throw error
            }
          }} />
        ) : (
          <section className="min-w-0 text-center">
            <h1 className="text-5xl font-semibold tracking-[-0.04em] text-balance sm:text-7xl">
              {session.role === 'procurement_manager' ? 'Organization requests' : 'My requests'}
            </h1>
            <p role="status" className="mt-3">{message || (!session.role && 'Contact your administrator to check your membership.')}</p>
            {session.role && <Button className="mt-10" disabled={!!pending} onClick={() => run('count')}>
              {pending === 'count' ? 'Checking…' : 'Check requests'}
            </Button>}
          </section>
        )}
      </main>
    </div>
  )
}
