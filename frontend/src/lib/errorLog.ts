/**
 * Local error log: the last uncaught errors, kept on this device only (never sent anywhere, not part of
 * backups or sync). Helps to find out what went wrong on a phone without remote telemetry.
 */
export interface ErrorEntry {
  /** Time of the latest occurrence (ms since epoch). */
  at: number
  kind: 'error' | 'unhandledrejection' | 'render'
  message: string
  stack?: string
  /** Page/location where it happened (path + hash, no query string). */
  where?: string
  /** Identical errors in a row are collapsed into one entry. */
  count: number
}

export const MAX_ERRORS = 50
const MAX_MESSAGE = 500
const MAX_STACK = 2000

/** Normalizes anything that can be thrown (Error, string, object, undefined) into a log entry. */
export function toErrorEntry(kind: ErrorEntry['kind'], reason: unknown, at: number, where?: string): ErrorEntry {
  let message: string
  let stack: string | undefined
  if (reason instanceof Error) {
    message = `${reason.name}: ${reason.message}`
    stack = reason.stack
  } else if (typeof reason === 'string') message = reason
  else {
    try {
      message = JSON.stringify(reason) ?? String(reason)
    } catch {
      message = String(reason)
    }
  }
  return {
    at,
    kind,
    message: message.slice(0, MAX_MESSAGE),
    ...(stack ? { stack: stack.slice(0, MAX_STACK) } : {}),
    ...(where ? { where } : {}),
    count: 1,
  }
}

/** Appends an entry (collapsing an identical repeat of the last one) and keeps the newest `max`. */
export function appendError(log: ErrorEntry[], entry: ErrorEntry, max = MAX_ERRORS): ErrorEntry[] {
  const last = log.at(-1)
  if (last && last.kind === entry.kind && last.message === entry.message) {
    return [...log.slice(0, -1), { ...last, at: entry.at, count: last.count + entry.count }]
  }
  return [...log, entry].slice(-max)
}

/** Plain-text report for copying into an issue or a message. */
export function formatErrorLog(entries: ErrorEntry[], meta: { userAgent?: string; now: number }): string {
  const head = [`openMacro error log · ${new Date(meta.now).toISOString()}`, meta.userAgent ? `Browser: ${meta.userAgent}` : null, `${entries.length} entries`]
  const body = [...entries].reverse().map((e) =>
    [
      `[${new Date(e.at).toISOString()}] ${e.kind}${e.count > 1 ? ` ×${e.count}` : ''}${e.where ? ` at ${e.where}` : ''}`,
      e.message,
      // V8 stacks repeat the message in their first line.
      e.stack?.startsWith(e.message) ? e.stack.split('\n').slice(1).join('\n') : e.stack,
    ]
      .filter(Boolean)
      .join('\n'),
  )
  return [...head.filter(Boolean), '', ...body].join('\n\n').replace(/\n{3,}/g, '\n\n')
}
