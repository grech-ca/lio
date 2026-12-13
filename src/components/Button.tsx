import type { ComponentProps } from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { twMerge } from 'tailwind-merge'

const button = cva(
  'inline-flex items-center justify-center rounded-full font-medium cursor-pointer motion-safe:transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink disabled:cursor-not-allowed disabled:opacity-40',
  {
    variants: {
      variant: {
        primary: 'bg-ink text-white enabled:hover:bg-neutral-700',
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

type ButtonProps = ComponentProps<'button'> & VariantProps<typeof button>

export function Button({ variant, size, className, type = 'button', ...props }: ButtonProps) {
  return <button type={type} className={twMerge(button({ variant, size }), className)} {...props} />
}
