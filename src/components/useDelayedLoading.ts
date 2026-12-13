import { useEffect, useState } from 'react'

export function useDelayedLoading(pending: boolean) {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    if (!pending) return
    const timer = setTimeout(() => setVisible(true), 150)
    return () => {
      clearTimeout(timer)
      setVisible(false)
    }
  }, [pending])

  return pending && visible
}
