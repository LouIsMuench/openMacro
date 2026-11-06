import { useEffect, useState } from 'react'

/** The current hour (0–23); re-renders when the next hour starts, so "now" never goes stale while the app is open. */
export function useCurrentHour(): number {
  const [hour, setHour] = useState(() => new Date().getHours())
  // biome-ignore lint/correctness/useExhaustiveDependencies: `hour` re-arms the timer for the following hour
  useEffect(() => {
    const now = new Date()
    const next = new Date(now)
    next.setHours(now.getHours() + 1, 0, 0, 50)
    const id = setTimeout(() => setHour(new Date().getHours()), next.getTime() - now.getTime())
    return () => clearTimeout(id)
  }, [hour])
  return hour
}
