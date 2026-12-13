import type { ComponentProps } from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { useDelayedLoading } from './useDelayedLoading'
import { twMerge } from 'tailwind-merge'

const button = cva(
  'inline-flex items-center justify-center rounded-full font-medium cursor-pointer motion-safe:transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink disabled:cursor-not-allowed disabled:opacity-40',
  {
    variants: {
      variant: {
        primary: 'bg-ink text-white enabled:hover:bg-neutral-700',
        outline: 'border border-line bg-transparent text-ink enabled:hover:border-muted',
        secondary: 'bg-surface text-ink enabled:hover:bg-neutral-200',
      },
      size: {
        medium: 'min-h-11 px-6 text-base',
        large: 'min-h-14 px-8 text-lg',
      },
    },
    defaultVariants: { variant: 'primary', size: 'medium' },
  },
)

type ButtonProps = ComponentProps<'button'> & VariantProps<typeof button> & {
  pending?: boolean
  loadingLabel?: string
}

export function Button({
  variant, size, className, type = 'button', pending = false, loadingLabel, disabled, children, ...props
}: ButtonProps) {
  const loading = useDelayedLoading(pending)
  return (
    <button type={type} disabled={disabled || pending} aria-busy={loading || undefined}
      className={twMerge(button({ variant, size }), pending && 'disabled:opacity-100', className)} {...props}>
      {loadingLabel ? (
        <span className="inline-grid place-items-center">
          <span aria-hidden={loading} className="button-label">{children}</span>
          <span aria-hidden={!loading} className="button-label">
            <span aria-hidden="true" className="size-4 shrink-0 rounded-full border-2 border-current border-r-transparent motion-safe:animate-spin" />
            {loadingLabel}
          </span>
        </span>
      ) : children}
    </button>
  )
}
