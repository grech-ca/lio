import { Tooltip } from 'radix-ui'
import { useHydrated } from '@tanstack/react-router'
import { useEffect, useLayoutEffect, useRef, useState, type ComponentType } from 'react'
import { StatusChip } from './StatusChip'
import type { trpc } from '../trpc'
import { Avatar } from './Avatar'
import { Button } from './Button'

type Requests = Awaited<ReturnType<typeof trpc.listRequests.query>>
const rowHeightRem = 3.5

function requestUrl(request: Requests[number]) {
  return request.status === 'draft' ? '/requests/new?draft=' + request.id : '/orders/' + request.id
}

// The server and initial browser render must agree before using the browser's locale and time zone.
const initialDate = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' })
const localDate = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' })

const exactDate = new Intl.DateTimeFormat(undefined, { dateStyle: 'long', timeStyle: 'long' })

type Column = { header: string; Cell: ComponentType<{ request: Requests[number] }> }

function dateColumn(header: string, key: 'createdAt' | 'updatedAt'): Column {
  return {
    header,
    Cell: function DateCell({ request }) {
      const date = new Date(request[key])
      const hydrated = useHydrated()
      return (
        <Tooltip.Root>
          <Tooltip.Trigger asChild>
            <a href={requestUrl(request)} aria-label={hydrated ? `${header}: ${exactDate.format(date)}` : header}
              className="relative inline-flex min-h-11 items-center rounded focus-visible:outline-2 focus-visible:outline-offset-2">
              <time dateTime={request[key]}>{(hydrated ? localDate : initialDate).format(date)}</time>
            </a>
          </Tooltip.Trigger>
          <Tooltip.Portal>
            <Tooltip.Content sideOffset={4} collisionPadding={12}
              className="z-30 max-w-[calc(100vw-1.5rem)] animate-dropdown data-[state=closed]:animate-none rounded-lg bg-ink px-3 py-2 text-base text-white tabular-nums">
              {exactDate.format(date)}
            </Tooltip.Content>
          </Tooltip.Portal>
        </Tooltip.Root>
      )
    },
  }
}

const columns: Column[] = [
  {
    header: 'Order number',
    Cell: ({ request }) => (
      <a href={requestUrl(request)} title={request.id} aria-label={`${request.status === 'draft' ? 'Edit draft' : 'Open order'} ${request.id}, ${request.title}`}
        className="font-medium after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2">
        #{request.id.slice(0, 8).toUpperCase()}
      </a>
    ),
  },
  { header: 'Subject', Cell: ({ request }) => (
    <div className="truncate font-medium" title={request.title}>{request.title.trim() || 'Untitled request'}</div>
  ) },
  dateColumn('Date added', 'createdAt'),
  dateColumn('Date updated', 'updatedAt'),
  {
    header: 'Total cost',
    Cell: function TotalCost({ request }) {
      const hydrated = useHydrated()
      if (request.totalCost === null) return '—'
      return new Intl.NumberFormat(hydrated ? undefined : 'en-US', {
        style: 'currency', currency: request.currency,
      }).format(Number(request.totalCost))
    },
  },
  {
    header: 'Requester',
    Cell: ({ request }) => (
      <div className="flex items-center gap-2 [&>svg]:shrink-0">
        <Avatar name={request.requester} size={32} />
        <span className="truncate" title={request.requester}>{request.requester}</span>
      </div>
    ),
  },
  {
    header: 'Status',
    Cell: ({ request }) => <StatusChip status={request.status} />,
  },
]

export function RequestsTable({ requests, onVisible }: { requests: Requests; onVisible?: (ids: string[]) => void }) {
  const wrapper = useRef<HTMLDivElement>(null)
  const frame = useRef<HTMLDivElement>(null)
  const [pageSize, setPageSize] = useState(10)
  const [firstRow, setFirstRow] = useState(0)
  const pageCount = Math.ceil(requests.length / pageSize)
  const pageIndex = Math.min(Math.floor(firstRow / pageSize), Math.max(0, pageCount - 1))
  const rows = requests.slice(pageIndex * pageSize, (pageIndex + 1) * pageSize)

  useLayoutEffect(() => {
    const container = frame.current!
    function fitPage() {
      // Measure outside the animated frame so its entrance cannot change the page size.
      const top = wrapper.current!.getBoundingClientRect().top + window.scrollY
      const rowHeight = rowHeightRem * parseFloat(getComputedStyle(document.documentElement).fontSize)
      const scrollbar = container.offsetHeight - container.clientHeight
      const size = top + rowHeight * 21 + scrollbar + 2 <= window.innerHeight ? 20 : 10
      setPageSize(size)
    }
    fitPage()
    window.addEventListener('resize', fitPage)
    return () => window.removeEventListener('resize', fitPage)
  }, [])

  useEffect(() => {
    if (!onVisible) return
    const visible = new Set<string>()
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        const id = (entry.target as HTMLElement).dataset.pollId!
        if (entry.isIntersecting) visible.add(id)
        else visible.delete(id)
      }
      onVisible([...visible].sort())
    })
    onVisible([])
    frame.current!.querySelectorAll('[data-poll-id]').forEach(row => observer.observe(row))
    return () => observer.disconnect()
  }, [requests, pageIndex, pageSize, onVisible])

  return (
    <div ref={wrapper}>
      <div className="request-enter request-frame overflow-hidden rounded-2xl border border-line">
        <div ref={frame} className="overflow-x-auto overflow-y-hidden focus-visible:outline-2 focus-visible:-outline-offset-2"
          style={{ minHeight: `${(pageSize + 1) * rowHeightRem}rem` }}
          role="region" aria-label="Requests" tabIndex={0}>
          <table className="request-grid grid min-w-[82rem] text-left whitespace-nowrap [&_tr]:h-14 [&_tr>:nth-child(5)]:text-right">
            <thead className="bg-surface text-muted">
              <tr className="border-b border-line">
                {columns.map(({ header }) => (
                  <th key={header} scope="col" className="px-4 font-medium">
                    {header}
                  </th>
                ))}
              </tr>
            </thead>
            <Tooltip.Provider delayDuration={300}>
              <tbody className="request-enter [animation-delay:70ms]">
                {rows.map(request => (
                  <tr key={request.id} data-poll-id={request.status === 'in_progress' ? request.id : undefined} className="relative border-b border-line hover:bg-surface focus-within:bg-surface">
                    {columns.map(({ header, Cell }) => (
                      <td key={header} className="px-4 tabular-nums">
                        <Cell request={request} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </Tooltip.Provider>
          </table>
          {!requests.length && (
            <div style={{ height: `${pageSize * rowHeightRem}rem` }}
              className="request-enter request-follow sticky left-0 flex flex-col items-center justify-center px-6 text-center">
              <svg aria-hidden="true" viewBox="0 0 128 104" className="mb-6 w-32" fill="none"
                stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M25 42h78l14 36H11z" className="fill-surface stroke-muted" />
                <g transform="rotate(-9 64 44)">
                  <path d="M38 9h38l14 14v67H38z" fill="white" />
                  <path d="M76 9v14h14M49 32h17M49 43h30M49 54h23" />
                </g>
                <path d="M11 70h36a17 17 0 0 0 34 0h36v20a6 6 0 0 1-6 6H17a6 6 0 0 1-6-6z" fill="white" />
                <path d="M100 28h16m-8-8v16" />
              </svg>
              <h2 className="text-2xl font-semibold tracking-tight">No requests yet</h2>
              <p className="mt-2 max-w-sm text-pretty text-muted">Write a request manually or drag and drop a PDF file to get started.</p>
            </div>
          )}
        </div>
      </div>
      {pageCount > 1 && (
        <nav aria-label="Request pages" className="mt-6 flex items-center justify-end gap-3">
          <Button variant="secondary" disabled={pageIndex === 0} onClick={() => setFirstRow((pageIndex - 1) * pageSize)}>Previous</Button>
          <span aria-live="polite" className="text-muted tabular-nums">{pageIndex + 1} of {pageCount}</span>
          <Button variant="secondary" disabled={pageIndex === pageCount - 1} onClick={() => setFirstRow((pageIndex + 1) * pageSize)}>Next</Button>
        </nav>
      )}
    </div>
  )
}
