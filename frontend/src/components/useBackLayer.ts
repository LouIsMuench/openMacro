import { useEffect, useId, useRef } from 'react'
import { registerOverlay, unregisterOverlay } from '../store/backButton'
import { useUI } from '../store/useUI'

/**
 * Makes a component-local overlay (a sheet or panel opened with useState, the numpad, …) a back-button
 * layer: while `open`, the Android back button / browser back closes it via `close` before anything below.
 */
export function useBackLayer(open: boolean, close: () => void) {
  const id = useId()
  const closeRef = useRef(close)
  closeRef.current = close
  useEffect(() => {
    if (!open) return
    registerOverlay(useUI, id, () => closeRef.current())
    return () => unregisterOverlay(useUI, id)
  }, [open, id])
}
