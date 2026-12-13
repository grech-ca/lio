import { useState } from 'react'
import { Button } from './Button'

type Props = {
  onSignIn: (credentials: { username: string; password: string }) => Promise<string | void>
}

export function SignIn({ onSignIn }: Props) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string>()
  const field = 'mt-2 block min-h-12 w-full rounded-xl border border-muted px-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink'

  return (
    <form className="w-full max-w-sm" onSubmit={async event => {
      event.preventDefault()
      const data = new FormData(event.currentTarget)
      setPending(true)
      setError(undefined)
      try {
        const message = await onSignIn({
          username: String(data.get('username')).trim(),
          password: String(data.get('password')),
        })
        if (message) setError(message)
      } catch {
        setError('Could not sign in. Check your connection and try again.')
      } finally {
        setPending(false)
      }
    }}>
      <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">Sign in to Lio</h1>
      <p className="mt-3 text-muted">Use your work account to access purchase requests.</p>
      <label className="mt-12 block font-medium">
        Username
        <input className={field} name="username" autoComplete="username" autoCapitalize="none"
          required maxLength={30} pattern=".*\S.*" />
      </label>
      <label className="mt-6 block font-medium">
        Password
        <input className={field} name="password" type="password" autoComplete="current-password"
          required maxLength={128} />
      </label>
      {error && <p className="mt-3" role="alert">{error}</p>}
      <Button type="submit" className="mt-8 w-full" size="large" disabled={pending}>
        {pending ? 'Signing in…' : 'Sign in'}
      </Button>
    </form>
  )
}
