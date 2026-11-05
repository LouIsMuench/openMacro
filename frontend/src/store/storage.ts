import { del, get, set } from 'idb-keyval'
import type { StateStorage } from 'zustand/middleware'

export const STORAGE_KEY = 'openmacro_state_v1'

/** Zustand `StateStorage` adapter backed by IndexedDB (idb-keyval default store). */
export const idbStorage: StateStorage = {
  getItem: async (name) => (await get<string>(name)) ?? null,
  setItem: (name, value) => set(name, value),
  removeItem: (name) => del(name),
}

/** Asks the browser not to evict our IndexedDB under storage pressure. Never throws. */
export async function requestPersistentStorage(nav: Pick<Navigator, 'storage'> | undefined = globalThis.navigator): Promise<boolean> {
  try {
    if (!nav?.storage?.persist) return false
    if (await nav.storage.persisted?.()) return true
    return await nav.storage.persist()
  } catch {
    return false
  }
}
