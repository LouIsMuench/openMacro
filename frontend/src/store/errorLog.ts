import { del, get, set } from 'idb-keyval'
import { create } from 'zustand'
import { appendError, MAX_ERRORS, toErrorEntry, type ErrorEntry } from '../lib/errorLog'
import { useUI } from './useUI'

/** Separate IndexedDB key: device-local, never synced, not part of backups. */
export const ERROR_LOG_KEY = 'openmacro_errors_v1'

export const useErrorLog = create<{ entries: ErrorEntry[] }>(() => ({ entries: [] }))

const persist = (entries: ErrorEntry[]) => set(ERROR_LOG_KEY, entries).catch(() => {})

/** Records an error locally. Never throws — logging must not cause new errors. */
export function recordError(kind: ErrorEntry['kind'], reason: unknown, where = globalThis.location ? location.pathname + location.hash : undefined) {
  try {
    const entries = appendError(useErrorLog.getState().entries, toErrorEntry(kind, reason, Date.now(), where))
    useErrorLog.setState({ entries })
    void persist(entries)
  } catch {
    /* ignore */
  }
}

/**
 * Records an error and tells the user about it. For failures they must notice: a console.error reaches nobody,
 * and a caught error never reaches the error log's own window listeners either.
 */
export function reportError(reason: unknown, message: string) {
  recordError('error', reason)
  useUI.getState().showToast(message)
}

/**
 * Runs a job whose failure the user must see (saving or sharing a file): `void job` would end as a silent
 * rejection, which only the error log would catch, and only when nobody caught it first.
 */
export const runReported = (job: Promise<unknown>, message: string) => void job.catch((err) => reportError(err, message))

/** Loads earlier entries; errors recorded meanwhile are kept (appended after the stored ones). */
export async function loadErrorLog() {
  try {
    const stored = (await get<ErrorEntry[]>(ERROR_LOG_KEY)) ?? []
    const merged = [...stored, ...useErrorLog.getState().entries].slice(-MAX_ERRORS)
    useErrorLog.setState({ entries: merged })
  } catch {
    /* IndexedDB unavailable (private mode) — keep the in-memory log */
  }
}

export async function clearErrorLog() {
  useErrorLog.setState({ entries: [] })
  await del(ERROR_LOG_KEY).catch(() => {})
}

/** Catches uncaught errors and unhandled promise rejections. Returns a function that uninstalls it. */
export function installErrorLog(win: Pick<Window, 'addEventListener' | 'removeEventListener'> = window): () => void {
  const onError = (e: ErrorEvent) => recordError('error', e.error ?? e.message)
  const onRejection = (e: PromiseRejectionEvent) => recordError('unhandledrejection', e.reason)
  win.addEventListener('error', onError)
  win.addEventListener('unhandledrejection', onRejection)
  void loadErrorLog()
  return () => {
    win.removeEventListener('error', onError)
    win.removeEventListener('unhandledrejection', onRejection)
  }
}
