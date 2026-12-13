import { useId, useRef, useState } from 'react'
import { Avatar } from './Avatar'
import { Button } from './Button'

const roles = { employee: 'Employee', procurement_manager: 'Procurement manager' }

type Props = {
  name: string
  role: keyof typeof roles | null
  disabled?: boolean
  onSignOut: () => Promise<void>
}

export function Topbar({ name, role, disabled, onSignOut }: Props) {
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
      dialog.current?.close()
      setStatus('idle')
    } catch {
      setStatus('error')
    }
  }

  return (
    <header className="flex h-20 items-center justify-between border-b border-line px-6 sm:px-12">
      <svg role="img" aria-label="Grechka's Case Study" viewBox="0 0 120 48" width="120" height="48"
        className="fill-ink font-extrabold tracking-[-0.04em]" fontSize="21">
        <text x="0" y="19">Grechka's</text>
        <text x="0" y="40">Case Study</text>
      </svg>
      <button type="button" aria-label={`Account for ${name}`} popoverTarget={menuId}
        className="cursor-pointer rounded-full hover:outline-2 focus-visible:outline-2 outline-offset-4 outline-ink">
        <Avatar name={name} />
      </button>
      <div ref={menu} id={menuId} popover="auto"
        className="absolute inset-auto top-18 right-6 m-0 max-h-[calc(100dvh-6rem)] w-72 max-w-[calc(100%-3rem)] rounded-2xl border border-line bg-white p-5 text-ink sm:right-12">
        <p className="wrap-anywhere font-semibold">{name}</p>
        <p className="text-muted">{role ? roles[role] : 'No role assigned'}</p>
        <Button variant="secondary" className="mt-5 w-full" disabled={disabled} onClick={() => {
          menu.current?.hidePopover()
          setStatus('idle')
          dialog.current?.showModal()
        }}>Log out</Button>
      </div>
      <dialog ref={dialog} aria-labelledby={titleId} onCancel={event => {
        if (pending) event.preventDefault()
      }} className="m-auto w-96 max-w-[calc(100%-3rem)] rounded-2xl bg-white p-6 text-ink backdrop:bg-ink/35">
        <h2 id={titleId} className="text-2xl font-semibold tracking-tight">Log out?</h2>
        <p className="mt-2 text-muted">You’ll need to sign in again to access your requests.</p>
        {status === 'error' && <p role="alert" className="mt-4">Could not log out. Check your connection and try again.</p>}
        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <Button variant="secondary" disabled={pending} onClick={() => dialog.current?.close()}>Cancel</Button>
          <Button disabled={pending} onClick={signOut}>{pending ? 'Logging out…' : 'Log out'}</Button>
        </div>
      </dialog>
    </header>
  )
}
