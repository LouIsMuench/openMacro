import { useSyncExternalStore } from 'react'

/** "Eaten | Left" on the Overview's day card and in the food log: one choice, remembered on this device. */
export type DayView = 'eaten' | 'left'
export const DAY_VIEW_KEY = 'openmacro.dayView'

const listeners = new Set<() => void>()
let current: DayView = (() => {
  try {
    return localStorage.getItem(DAY_VIEW_KEY) === 'left' ? 'left' : 'eaten'
  } catch {
    return 'eaten'
  }
})()

export function setDayView(v: DayView) {
  current = v
  try {
    localStorage.setItem(DAY_VIEW_KEY, v)
  } catch {
    /* private mode: the choice just isn't remembered */
  }
  for (const l of listeners) l()
}

/** The shared day view; both places update together. */
export function useDayView(): [DayView, (v: DayView) => void] {
  const v = useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => current,
  )
  return [v, setDayView]
}
