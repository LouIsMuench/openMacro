import { useEffect, useMemo, useRef } from 'react'
import type { AiError as AiErrorCode } from '../../lib/ai/provider'

/**
 * The frame every AI request runs in: one request at a time (a new one aborts the previous), "Cancel", and
 * aborting on unmount. Stable across renders.
 */
export function useAiRequest() {
  const current = useRef<AbortController | null>(null)
  const req = useMemo(() => {
    const cancel = () => current.current?.abort()
    /** Aborts the previous request and hands out the controller of the new one. */
    const start = () => {
      cancel()
      const ctrl = new AbortController()
      current.current = ctrl
      return ctrl
    }
    /**
     * Runs `work` with the new request's signal. A throw is `bad-response` (not after an abort); `settled` runs
     * at the end while this is still the latest request.
     */
    const run = async (work: (signal: AbortSignal) => Promise<void>, onError: (error: AiErrorCode) => void, settled?: () => void) => {
      const ctrl = start()
      try {
        await work(ctrl.signal)
      } catch {
        if (!ctrl.signal.aborted) onError('bad-response')
      } finally {
        if (current.current === ctrl) settled?.()
      }
    }
    return { cancel, start, run }
  }, [])
  useEffect(() => req.cancel, [req])
  return req
}
