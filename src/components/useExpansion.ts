import { useReducedMotion } from 'motion/react'

export function useExpansion() {
  const reduced = useReducedMotion()
  const spring = reduced ? { duration: 0 } : { type: 'spring' as const, duration: 0.35, bounce: 0 }
  return {
    initial: { height: 0, opacity: 0, scale: reduced ? 1 : 0.98 },
    animate: { height: 'auto', opacity: 1, scale: 1 },
    exit: { height: 0, opacity: 0, transition: { height: spring, opacity: { duration: 0.2 } } },
    transition: { height: spring, scale: spring, opacity: { duration: 0.35, ease: 'easeOut' as const } },
  }
}
