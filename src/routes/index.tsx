import { createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import { Button } from '../components/Button'
import { trpc } from '../trpc'

export const Route = createFileRoute('/')({ component: Home })

function Home() {
  const [message, setMessage] = useState('Check how many requests are on file.')
  const [pending, setPending] = useState(false)

  async function checkCount() {
    setPending(true)
    try {
      const count = await trpc.requestCount.query()
      setMessage(count === 0 ? 'No requests yet.' : count === 1 ? '1 request on file.' : `${count} requests on file.`)
    } catch {
      setMessage('Could not load requests. Check the database and try again.')
    } finally {
      setPending(false)
    }
  }

  return (
    <main className="grid min-h-svh place-content-center justify-items-center px-6 py-16 text-center">
      <h1 className="text-5xl font-semibold tracking-[-0.04em] text-balance sm:text-7xl">Purchase requests</h1>
      <p role="status" className="mt-5 text-lg text-muted sm:text-xl">{message}</p>
      <Button className="mt-10" size="large" disabled={pending} onClick={checkCount}>
        {pending ? 'Checking…' : 'Check requests'}
      </Button>
    </main>
  )
}
