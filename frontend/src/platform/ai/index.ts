import { useSyncExternalStore } from 'react'
import type { AiConnection } from '../../lib/ai/defaults'
import { modelForFeature, type AiFeature } from '../../lib/ai/models'
import type { AiProvider } from '../../lib/ai/provider'
import type { AiSettings, Settings } from '../../lib/appState'
import { useOnline } from '../../store/online'
import { useStore } from '../../store/useStore'
import { getAiKey, onAiKeyChange } from '../secrets'

/**
 * Entry to the AI module for the app. Small on purpose (it is part of the start bundle because of
 * `useAiAvailable`); the adapter itself is loaded with import() when a request starts.
 */

/** "Via my server" only counts while the app syncs with a server; otherwise requests go direct. */
export const aiRoute = (s: Pick<Settings, 'ai' | 'syncMode'>): 'direct' | 'server' =>
  s.ai?.route === 'server' && s.syncMode === 'server' ? 'server' : 'direct'

// "A key is stored": read once on start, then kept up to date by setAiKey / clearAiKey.
let hasKey = false
const keyListeners = new Set<() => void>()
const setHasKey = (v: boolean) => {
  if (v === hasKey) return
  hasKey = v
  for (const l of keyListeners) l()
}
onAiKeyChange(setHasKey)
let checked = false
function checkKeyOnce() {
  if (checked) return
  checked = true
  void getAiKey().then((k) => setHasKey(!!k))
}
const subscribeKey = (l: () => void) => {
  checkKeyOnce()
  keyListeners.add(l)
  return () => keyListeners.delete(l)
}

/** True while a key is stored on this device (or held for this session). */
const useHasAiKey = () =>
  useSyncExternalStore(
    subscribeKey,
    () => hasKey,
    () => false,
  )

/** AI entry points show only when the module is on, the device is online and a key (or the server route) is there. */
export function aiAvailable(ai: AiSettings | undefined, route: 'direct' | 'server', online: boolean, keyStored: boolean): boolean {
  return !!ai?.enabled && online && (keyStored || route === 'server')
}

export function useAiAvailable(): boolean {
  const ai = useStore((s) => s.settings.ai)
  const route = useStore((s) => aiRoute(s.settings))
  const online = useOnline()
  const key = useHasAiKey()
  return aiAvailable(ai, route, online, key)
}

/** Route, address and credentials for the current settings (the key is read only for the direct route). */
export async function aiConnection(): Promise<AiConnection> {
  const s = useStore.getState().settings
  const route = aiRoute(s)
  return { route, baseUrl: s.ai?.baseUrl, apiKey: route === 'direct' ? await getAiKey() : null, serverUrl: s.serverUrl, syncToken: s.syncToken }
}

/** The provider for the current settings. Without a key (or sync token) it answers "no-key" and sends nothing. */
export async function getProvider(feature: AiFeature): Promise<AiProvider> {
  const model = modelForFeature(useStore.getState().settings.ai, feature)
  const connection = await aiConnection()
  const { createOpenAiCompatibleProvider } = await import('./openaiCompatible')
  return createOpenAiCompatibleProvider({ ...connection, model })
}
