import { useEffect } from 'react'

// Edits live only in memory, so a refresh or a closed tab loses them.
// While there is work to lose, ask the browser to confirm before leaving.
export function useLeaveWarning(active: boolean) {
  useEffect(() => {
    if (!active) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [active])
}
