import { Tooltip } from 'radix-ui'
import { useHydrated } from '@tanstack/react-router'
import { flexRender, getCoreRowModel, getPaginationRowModel, useReactTable, type ColumnDef } from '@tanstack/react-table'
import { useEffect, useLayoutEffect, useRef } from 'react'
import { StatusChip } from './StatusChip'
import type { trpc } from '../trpc'
import { Avatar } from './Avatar'
import { Button } from './Button'

type Requests = Awaited<ReturnType<typeof trpc.listRequests.query>>
const rowHeightRem = 3.5

// The server and initial browser render must agree before using the browser's locale and time zone.
const initialDate = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' })
const localDate = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' })

const exactDate = new Intl.DateTimeFormat(undefined, { dateStyle: 'long', timeStyle: 'long' })

function dateColumn(header: string, key: 'createdAt' | 'updatedAt'): ColumnDef<Requests[number]> {
  return {
    header,
    cell: function DateCell({ row: { original } }) {
      const date = new Date(original[key])
      const hydrated = useHydrated()
      return (
        <Tooltip.Root>
          <Tooltip.Trigger asChild>
            <a href={`/orders/${original.id}`} aria-label={hydrated ? `${header}: ${exactDate.format(date)}` : header}
              className="relative inline-flex min-h-11 items-center rounded focus-visible:outline-2 focus-visible:outline-offset-2">
              <time dateTime={original[key]}>{(hydrated ? localDate : initialDate).format(date)}</time>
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

const columns: ColumnDef<Requests[number]>[] = [
  {
    header: 'Order number',
    cell: ({ row: { original: request } }) => (
      <a href={`/orders/${request.id}`} title={request.id} aria-label={`Open order ${request.id}, ${request.title}`}
        className="font-medium after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2">
        #{request.id.slice(0, 8).toUpperCase()}
      </a>
    ),
  },
  { header: 'Subject', accessorKey: 'title', cell: ({ row }) => (
    <div className="truncate font-medium" title={row.original.title}>{row.original.title}</div>
  ) },
  dateColumn('Date added', 'createdAt'),
  dateColumn('Date updated', 'updatedAt'),
  {
    header: 'Total cost',
    cell: function TotalCost({ row: { original: request } }) {
      return new Intl.NumberFormat(useHydrated() ? undefined : 'en-US', {
        style: 'currency', currency: request.currency,
      }).format(Number(request.totalCost))
    },
  },
  {
    header: 'Requester',
    cell: ({ row }) => (
      <div className="flex items-center gap-2 [&>svg]:shrink-0">
        <Avatar name={row.original.requester} size={32} />
        <span className="truncate" title={row.original.requester}>{row.original.requester}</span>
      </div>
    ),
  },
  {
    header: 'Status',
    cell: ({ row }) => <StatusChip status={row.original.status} />,
  },
]

export function RequestsTable({ requests, onVisible }: { requests: Requests; onVisible?: (ids: string[]) => void }) {
  const wrapper = useRef<HTMLDivElement>(null)
  const frame = useRef<HTMLDivElement>(null)
  const table = useReactTable({
    data: requests,
    columns,
    autoResetPageIndex: false,
    getRowId: request => request.id,
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: { pagination: { pageIndex: 0, pageSize: 10 } },
  })

  useLayoutEffect(() => {
    const container = frame.current!
    function fitPage() {
      // Measure outside the animated frame so its entrance cannot change the page size.
      const top = wrapper.current!.getBoundingClientRect().top + window.scrollY
      const rowHeight = rowHeightRem * parseFloat(getComputedStyle(document.documentElement).fontSize)
      const scrollbar = container.offsetHeight - container.clientHeight
      const size = top + rowHeight * 21 + scrollbar + 2 <= window.innerHeight ? 20 : 10
      if (table.getState().pagination.pageSize !== size) table.setPageSize(size)
    }
    fitPage()
    window.addEventListener('resize', fitPage)
    return () => window.removeEventListener('resize', fitPage)
  }, [table])

  const { pageSize, pageIndex } = table.getState().pagination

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
                {table.getFlatHeaders().map(header => (
                  <th key={header.id} scope="col" className="px-4 font-medium">
                    {flexRender(header.column.columnDef.header, header.getContext())}
                  </th>
                ))}
              </tr>
            </thead>
            <Tooltip.Provider delayDuration={300}>
              <tbody className="request-enter [animation-delay:70ms]">
                {table.getRowModel().rows.map(row => (
                  <tr key={row.id} data-poll-id={row.original.status === 'in_progress' ? row.id : undefined} className="relative border-b border-line hover:bg-surface focus-within:bg-surface">
                    {row.getVisibleCells().map(cell => (
                      <td key={cell.id} className="px-4 tabular-nums">
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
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
      {table.getPageCount() > 1 && (
        <nav aria-label="Request pages" className="mt-6 flex items-center justify-end gap-3">
          <Button variant="secondary" disabled={!table.getCanPreviousPage()} onClick={() => table.previousPage()}>Previous</Button>
          <span aria-live="polite" className="text-muted tabular-nums">{pageIndex + 1} of {table.getPageCount()}</span>
          <Button variant="secondary" disabled={!table.getCanNextPage()} onClick={() => table.nextPage()}>Next</Button>
        </nav>
      )}
    </div>
  )
}
