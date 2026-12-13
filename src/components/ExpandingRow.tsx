import { motion, useIsPresent } from 'motion/react'
import type { ReactNode } from 'react'
import { useExpansion } from './useExpansion'

export function ExpandingRow({ label, children }: { label: string; children: ReactNode }) {
  const present = useIsPresent()
  const expansion = useExpansion()

  return (
    <motion.div {...expansion} className="overflow-clip [overflow-clip-margin:6px]">
      <fieldset aria-label={label} disabled={!present} inert={!present} className="min-w-0 pt-6">
        {children}
      </fieldset>
    </motion.div>
  )
}
