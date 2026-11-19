/** Device-local settings that are secret or point at a private server: never part of the blocked-screen export. */
const SECRET_SETTINGS = ['syncToken', 'serverUrl'] as const

/**
 * The stored value as the blocked screen exports it: unchanged, except that `state.settings.syncToken` and
 * `state.settings.serverUrl` are removed when the value parses as JSON. The shape is not checked (it may come from a
 * newer app); a value that does not parse is returned as it is.
 */
export function storedForExport(raw: unknown): string {
  const text = typeof raw === 'string' ? raw : JSON.stringify(raw)
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return text
  }
  const settings = (parsed as { state?: { settings?: unknown } } | null)?.state?.settings
  if (settings == null || typeof settings !== 'object' || Array.isArray(settings)) return text
  if (!SECRET_SETTINGS.some((k) => k in settings)) return text
  for (const k of SECRET_SETTINGS) delete (settings as Record<string, unknown>)[k]
  return JSON.stringify(parsed)
}
