import { useHydrated } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { AnimatePresence, motion } from 'motion/react'
import { ExpandingRow } from './ExpandingRow'
import { useExpansion } from './useExpansion'
import { StatusChip } from './StatusChip'
import type { Discount } from '../pricing'
import type { Status } from '../requestStatus'
import type { trpc } from '../trpc'
import CheckIcon from '../icons/check.svg?react'
import CrossIcon from '../icons/cross.svg?react'
import CheckCircle from '../icons/check-circle.svg?react'
import { closeDialog } from './closeDialog'
import { Button } from './Button'
import CopyIcon from '../icons/copy.svg?react'
import { Avatar } from './Avatar'

type Props = {
  request: Awaited<ReturnType<typeof trpc.requestDetails.query>>
  onChangeStatus: (status: Status) => Promise<void>
}

function employee(name: string) {
  return (
    <dd className="inline-flex max-w-full items-center gap-2 rounded-full bg-surface py-1 pr-3 pl-1 font-medium">
      <span aria-hidden="true"><Avatar name={name} size={32} /></span>
      <span>{name}</span>
    </dd>
  )
}

export function RequestDetails({ request, onChangeStatus }: Props) {
  const hydrated = useHydrated()
  const expansion = useExpansion()
  const requestNumber = `#${request.id.slice(0, 8).toUpperCase()}`
  const dialog = useRef<HTMLDialogElement>(null)
  const confirmButton = useRef<HTMLButtonElement>(null)
  const [decision, setDecision] = useState<'closed' | 'rejected'>('closed')
  const action = decision === 'closed' ? 'Approve' : 'Reject'

  function confirmDecision(next: typeof decision) {
    setDecision(next)
    dialog.current?.showModal()
    confirmButton.current?.focus()
  }

  async function copyNumber() {
    try {
      await navigator.clipboard.writeText(requestNumber)
      toast.success('Request number copied', {
        id: 'request-number', icon: <CheckCircle aria-hidden="true" className="text-green-700" />,
      })
    } catch {
      toast.error('Could not copy. Allow clipboard access and try again.', { id: 'request-number' })
    }
  }

  const [pending, setPending] = useState<Status | null>(null)
  const saving = pending !== null
  const canDecide = request.canReview && request.status === 'in_progress'
  useEffect(() => {
    if (!canDecide && !saving) void closeDialog(dialog.current)
  }, [canDecide, saving])
  const [error, setError] = useState(false)
  const locale = hydrated ? undefined : 'en-US'
  const money = new Intl.NumberFormat(locale, { style: 'currency', currency: request.currency })
  const unitPrice = new Intl.NumberFormat(locale, { style: 'currency', currency: request.currency, maximumFractionDigits: 4 })
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 4 })
  const updated = new Intl.DateTimeFormat(locale, {
    dateStyle: 'medium', timeStyle: 'short', timeZone: hydrated ? undefined : 'UTC',
  })
  const { status } = request

  function formatDiscount(discount: Discount) {
    return discount.type === 'percentage' ? number.format(discount.value) + '%' : money.format(discount.value)
  }

  function price(total: string, original?: string) {
    return (
      <span className="flex flex-wrap justify-end gap-x-3 text-right tabular-nums">
        {original && <s className="font-normal text-muted">{money.format(Number(original))}</s>}
        <span>{money.format(Number(total))}</span>
      </span>
    )
  }

  async function changeStatus(next: Status) {
    setPending(next)
    setError(false)
    try {
      await onChangeStatus(next)
    } catch {
      setError(true)
    } finally {
      setPending(null)
      void closeDialog(dialog.current)
    }
  }

  return (
    <div className="grid items-start gap-y-10 pb-20 wrap-anywhere min-[992px]:grid-cols-[minmax(0,1fr)_20rem] min-[992px]:gap-x-12 xl:gap-x-20">
      <div>
        <h1 className="form-enter text-3xl font-semibold tracking-tight sm:text-4xl">{request.title}</h1>
        <div className="form-enter mt-1 flex flex-wrap items-center gap-x-3 text-muted">
          <button type="button" onClick={copyNumber} aria-label={`Copy request number ${requestNumber}`}
            className="-ml-2 select-none inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg px-2 tabular-nums hover:bg-surface hover:text-ink focus-visible:outline-2">
            {requestNumber}
            <CopyIcon aria-hidden="true" />
          </button>
        </div>
      </div>
      <aside aria-label="Request information"
        className="form-enter rounded-2xl border border-line p-6 min-[992px]:sticky min-[992px]:top-8 min-[992px]:col-start-2 min-[992px]:row-span-2 min-[992px]:row-start-1">
        <dl className="[&_dt]:mb-2 [&_dt]:text-muted">
          <div><dt>Requester</dt>{employee(request.requester)}</div>
          <div className="pt-6">
            <dt>Status</dt>
            <dd><StatusChip status={status} /></dd>
          </div>
          <div className="pt-6"><dt>Updated at</dt><dd><time dateTime={request.updatedAt}>{updated.format(new Date(request.updatedAt))}</time></dd></div>
          <AnimatePresence initial={false}>
            {request.reviewer && (
              <motion.div key={request.reviewer} {...expansion} className="overflow-clip">
                <dt className="pt-6">Reviewer</dt>{employee(request.reviewer)}
              </motion.div>
            )}
          </AnimatePresence>
        </dl>
        <AnimatePresence initial={false}>
          {request.canReview && (
            <ExpandingRow key={status} label="Review actions">
              <div className="border-t border-line pt-5">
                {status === 'open' && (
                  <Button variant="outline" className="w-full" pending={pending === 'in_progress'} loadingLabel="Starting review…"
                    onClick={() => changeStatus('in_progress')}>Start review</Button>
                )}
                {status === 'in_progress' && (
                  <>
                    <div className="grid grid-cols-2 gap-3">
                      <Button variant="outline" className="gap-1.5 px-2" disabled={saving} onClick={() => confirmDecision('rejected')}>
                        <CrossIcon aria-hidden="true" className="text-red-700" />Reject
                      </Button>
                      <Button variant="outline" className="gap-1.5 px-2" disabled={saving} onClick={() => confirmDecision('closed')}>
                        <CheckIcon aria-hidden="true" className="text-green-700" />Approve
                      </Button>
                    </div>
                    <Button variant="outline" className="mt-3 w-full"
                      pending={pending === 'open'} loadingLabel="Moving back to Open…" disabled={saving}
                      onClick={() => changeStatus('open')}>Move back to Open</Button>
                  </>
                )}
              </div>
            </ExpandingRow>
          )}
        </AnimatePresence>
        <AnimatePresence initial={false}>
          {error && (
            <motion.div {...expansion} className="overflow-clip" role="alert">
              <p className="pt-2 text-red-700">Could not save. Check the current status and try again.</p>
            </motion.div>
          )}
        </AnimatePresence>
        <dialog ref={dialog} aria-labelledby="decision-title" aria-describedby="decision-description"
          onCancel={event => {
            event.preventDefault()
            if (!saving) void closeDialog(dialog.current)
          }}
          className="m-auto w-96 max-w-[calc(100%-3rem)] rounded-2xl bg-white p-6 text-ink backdrop:bg-ink/35">
          <h2 id="decision-title" className="text-2xl font-semibold tracking-tight">{action} the request?</h2>
          <p id="decision-description" className="mt-3 text-muted">
            {action} “{request.title}” for {money.format(Number(request.total))}? This cannot be undone.
          </p>
          <div className="mt-6 grid grid-cols-2 gap-3 [&>button]:px-1">
            <Button variant="outline" disabled={saving} onClick={() => closeDialog(dialog.current)}>Cancel</Button>
            <Button ref={confirmButton} pending={pending === decision} disabled={!canDecide}
              onKeyDown={event => {
                if (event.key === 'Enter' && event.repeat) event.preventDefault()
              }}
              loadingLabel={decision === 'closed' ? 'Approving…' : 'Rejecting…'}
              onClick={() => changeStatus(decision)}>{action}</Button>
          </div>
        </dialog>
      </aside>

      <div className="form-enter min-w-0 space-y-12">
        <dl className="grid gap-6 sm:grid-cols-2 [&_dt]:mb-1 [&_dt]:text-muted">
          <div><dt>Supplier</dt><dd>{request.vendorName}</dd></div>
          <div><dt>Supplier VAT ID</dt><dd>{request.vendorVatId}</dd></div>
          <div><dt>Commodity group</dt><dd>{request.group}</dd></div>
          <div><dt>Category</dt><dd>{request.category}</dd></div>
        </dl>
        <section>
          <h2 className="mb-5 text-2xl font-semibold tracking-tight">Order items</h2>
          <ul className="divide-y divide-line border-y border-line">
            {request.items.map((item, index) => (
              <li key={index} className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2 py-5">
                <div className="min-w-0 flex-auto basis-48">
                  <p className="font-medium">{item.description}</p>
                  <p className="mt-1 text-muted tabular-nums">{number.format(item.quantity)} {item.unit} × {unitPrice.format(item.unitPrice)}</p>
                  {item.discount && <p className="mt-1 tabular-nums">Item discount {formatDiscount(item.discount)}</p>}
                </div>
                <div className="ml-auto">{price(item.total, item.original)}</div>
              </li>
            ))}
          </ul>
          <dl className="mt-6 space-y-3 [&>div]:flex [&>div]:justify-between [&>div]:gap-4">
            {request.discount && (
              <div><dt>Order discount</dt><dd className="text-right tabular-nums">{formatDiscount(request.discount)}</dd></div>
            )}
            <div><dt>Subtotal</dt><dd>{price(request.subtotal)}</dd></div>
            <div><dt>Tax ({number.format(request.taxRate)}%{request.pricesIncludeTax ? ', included' : ''})</dt><dd>{price(request.tax)}</dd></div>
            <div className="pt-3 text-xl font-semibold"><dt className="shrink-0">Total cost</dt><dd>{price(request.total, request.original)}</dd></div>
          </dl>
        </section>
        {request.notes && <section><h2 className="mb-3 text-2xl font-semibold tracking-tight">Notes</h2><p className="whitespace-pre-wrap">{request.notes}</p></section>}
        {request.rejectionReason && <section><h2 className="mb-3 text-2xl font-semibold tracking-tight">Rejection reason</h2><p>{request.rejectionReason}</p></section>}
      </div>
    </div>
  )
}
