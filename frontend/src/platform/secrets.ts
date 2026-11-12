import { del, get, set } from 'idb-keyval'
import { isNative } from './index'

/**
 * The AI API key — only on this device, never in the app state (`openmacro_state_v1`), so it is never part of
 * a backup, the sync payload, an automatic backup or a CSV export.
 *   Android app: encrypted with a key from the Android Keystore (`@aparajita/capacitor-secure-storage`).
 *   Browser / PWA: its own IndexedDB entry.
 *   "Only for this session": a module variable, gone after a reload.
 */
export const SECRET_IDB_KEY = 'openmacro_secret_ai_v1'
const NATIVE_KEY = 'openmacro_ai_key'

let sessionKey: string | null = null
const listeners = new Set<(hasKey: boolean) => void>()
const notify = (hasKey: boolean) => {
  for (const l of listeners) l(hasKey)
}

/** Called with true / false whenever a key is saved or deleted (for "AI available"). */
export function onAiKeyChange(listener: (hasKey: boolean) => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

// The module, not the plugin object: a plugin returned from an async function is awaited as a thenable
// (see pluginGuard.test.ts).
const securePlugin = () => import('@aparajita/capacitor-secure-storage')

async function readStored(): Promise<string | null> {
  if (isNative()) {
    const { SecureStorage } = await securePlugin()
    return (await SecureStorage.getItem(NATIVE_KEY)) || null
  }
  const v = await get<unknown>(SECRET_IDB_KEY)
  return typeof v === 'string' && v ? v : null
}

async function writeStored(key: string | null) {
  if (isNative()) {
    const { SecureStorage } = await securePlugin()
    if (key) await SecureStorage.setItem(NATIVE_KEY, key)
    else await SecureStorage.removeItem(NATIVE_KEY)
    return
  }
  if (key) await set(SECRET_IDB_KEY, key)
  else await del(SECRET_IDB_KEY)
}

export async function getAiKey(): Promise<string | null> {
  if (sessionKey) return sessionKey
  try {
    return await readStored()
  } catch {
    return null
  }
}

/** Saves the key. `sessionOnly`: kept in memory only, and a key saved before is deleted. */
export async function setAiKey(key: string, { sessionOnly = false }: { sessionOnly?: boolean } = {}): Promise<void> {
  const k = key.trim()
  if (!k) return clearAiKey()
  if (sessionOnly) {
    sessionKey = k
    await writeStored(null)
  } else {
    sessionKey = null
    await writeStored(k)
  }
  notify(true)
}

export async function clearAiKey(): Promise<void> {
  sessionKey = null
  await writeStored(null)
  notify(false)
}

/** True when the key only lives in memory (until the app is reloaded). */
export const isSessionKey = () => sessionKey != null

/** Masked for display: "sk-…wxyz" (last four characters); shorter than 8 characters → "…". */
export function maskKey(key: string): string {
  const k = key.trim()
  if (k.length < 8) return '…'
  return `${k.startsWith('sk-') ? 'sk-' : ''}…${k.slice(-4)}`
}

/** Test helper: forgets the in-memory key (a reload). */
export function forgetSessionKeyForTests() {
  sessionKey = null
}
