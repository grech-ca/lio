import { cva } from 'class-variance-authority'
import { useLayoutEffect, useRef } from 'react'
import { labels, type Status } from '../requestStatus'

const chip = cva('inline-flex justify-center overflow-hidden rounded-full align-middle font-medium whitespace-nowrap motion-safe:transition-[width,background-color,color] motion-safe:duration-300 motion-safe:ease-request', {
  variants: {
    status: {
      draft: 'bg-surface text-ink',
      open: 'bg-muted text-white',
      in_progress: 'bg-amber-400 text-ink',
      closed: 'bg-green-700 text-white',
      rejected: 'bg-red-700 text-white',
    },
  },
})

export function StatusChip({ status }: { status: Status }) {
  const label = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    const content = label.current!
    const observer = new ResizeObserver(() => {
      content.parentElement!.style.width = `${content.offsetWidth}px`
    })
    observer.observe(content)
    return () => observer.disconnect()
  }, [])

  return (
    <span className={chip({ status })}>
      <span ref={label} className="shrink-0 px-3 py-1">
        <span key={status} className="animate-dropdown">{labels[status]}</span>
      </span>
    </span>
  )
}
