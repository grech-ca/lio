import type { ReactNode } from 'react'

export function RequestPage({ children, wide = false }: { children: ReactNode; wide?: boolean }) {
  return (
    <main className={`relative min-h-[calc(100dvh-5rem)] ${wide ? '[--half:36rem]' : '[--half:27rem]'}`}>
      <a href="/" aria-label="Back to requests"
        className="request-back relative block w-16 py-4 pl-6 focus-visible:outline-2 focus-visible:-outline-offset-2 min-[992px]:absolute min-[992px]:inset-y-0 min-[992px]:w-[max(4rem,calc(50%-var(--half)))] min-[992px]:py-8 min-[992px]:pl-[min(var(--spacing-page),max(1.5rem,calc(25vw-var(--half)/2-1rem)))]">
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"
          className="relative size-7 min-[992px]:sticky min-[992px]:top-8 min-[992px]:size-8">
          <path d="M21 12H3m8-8-8 8 8 8" />
        </svg>
      </a>
      <div className="mx-auto max-w-[calc(var(--half)*2)] px-6 min-[992px]:w-[calc(100%-8rem)] min-[992px]:pt-12">
        {children}
      </div>
    </main>
  )
}
