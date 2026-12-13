import { useId, useRef, useState } from 'react'
import { closeDialog } from './closeDialog'
import { Avatar } from './Avatar'
import { Button } from './Button'

const roles = { employee: 'Employee', procurement_manager: 'Procurement manager' }

type Props = {
  name: string
  role: keyof typeof roles | null
  disabled?: boolean
  onSignOut: () => Promise<void>
  onSignedOut?: () => Promise<void>
}

export function Topbar({ name, role, disabled, onSignOut, onSignedOut }: Props) {
  const menuId = useId()
  const titleId = useId()
  const menu = useRef<HTMLDivElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const [status, setStatus] = useState<'idle' | 'pending' | 'error'>('idle')
  const pending = status === 'pending'

  async function signOut() {
    setStatus('pending')
    try {
      await onSignOut()
      setStatus('idle')
      await closeDialog(dialog.current)
      await onSignedOut?.()
    } catch {
      setStatus('error')
    }
  }

  return (
    <header className="flex h-20 items-center justify-between border-b border-line px-page">
      <a href="/" aria-label="Grechka's Case Study home" className="rounded focus-visible:outline-2 focus-visible:outline-offset-4">
        <svg role="img" aria-label="Grechka's Case Study" viewBox="0 0 120 48" width="120" height="48"
          className="fill-ink font-extrabold tracking-[-0.04em]" fontSize="21">
          <text x="0" y="19">Grechka's</text>
          <text x="0" y="40">Case Study</text>
        </svg>
      </a>
      <button type="button" aria-label={`Account for ${name}`} popoverTarget={menuId}
        className="cursor-pointer rounded-full hover:outline-2 focus-visible:outline-2 outline-offset-4 outline-ink">
        <Avatar name={name} />
      </button>
      <div ref={menu} id={menuId} popover="auto"
        className="animate-dropdown absolute inset-auto top-18 right-page m-0 max-h-[calc(100dvh-6rem)] w-72 max-w-[calc(100%-3rem)] rounded-2xl border border-line bg-white p-5 text-ink">
        <p className="wrap-anywhere font-semibold">{name}</p>
        <p className="text-muted">{role ? roles[role] : 'No role assigned'}</p>
        <Button variant="secondary" className="mt-5 w-full" disabled={disabled} onClick={() => {
          menu.current?.hidePopover()
          setStatus('idle')
          dialog.current?.showModal()
        }}>Log out</Button>
      </div>
      <dialog ref={dialog} aria-labelledby={titleId} onCancel={event => {
        event.preventDefault()
        if (!pending) void closeDialog(dialog.current)
      }} className="m-auto w-96 max-w-[calc(100%-3rem)] rounded-2xl bg-white p-6 text-ink backdrop:bg-ink/35">
        <h2 id={titleId} className="text-2xl font-semibold tracking-tight">Log out?</h2>
        <p className="mt-2 text-muted">You’ll need to sign in again to access your requests.</p>
        {status === 'error' && <p role="alert" className="mt-4">Could not log out. Check your connection and try again.</p>}
        <div className="mt-6 grid grid-cols-2 gap-3 [&>button]:px-1">
          <Button variant="secondary" disabled={pending} onClick={() => closeDialog(dialog.current)}>Cancel</Button>
          <Button pending={pending} loadingLabel="Logging out…" onClick={signOut}>Log out</Button>
        </div>
      </dialog>
    </header>
  )
}
