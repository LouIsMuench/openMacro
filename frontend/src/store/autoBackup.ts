import { del, get, set } from 'idb-keyval'
import { autoBackupDue, writeBackupToFolder, type BackupFolder } from '../lib/autoBackup'
import { todayISO } from '../lib/dates'
import { isNative, NATIVE_BACKUP_DIR, nativeBackupFolder } from '../platform'
import { backupJson, markBackedUp } from './backup'
import { useStore } from './useStore'
import { useUI } from './useUI'

/** The folder handle lives under its own IndexedDB key (device-local, never synced or exported). */
const FOLDER_KEY = 'openmacro_backup_folder'

type FolderHandle = BackupFolder & {
  queryPermission(o: { mode: 'readwrite' }): Promise<PermissionState>
  requestPermission(o: { mode: 'readwrite' }): Promise<PermissionState>
}

/**
 * Android app: Documents/openMacro on the phone. Browser: File System Access API (desktop Chrome/Edge);
 * phone browsers, Firefox and Safari fall back to the reminder.
 */
export const isAutoBackupSupported = () => isNative() || (typeof window !== 'undefined' && 'showDirectoryPicker' in window)

export type AutoBackupResult = 'written' | 'not-due' | 'off' | 'unsupported' | 'needs-permission' | 'error'

/**
 * Writes the weekly backup into the chosen folder. Without a user gesture the browser may not grant
 * access again after a restart — then the settings page shows "Allow access" (`interactive` re-asks).
 */
export async function runAutoBackup({ interactive = false, force = false } = {}): Promise<AutoBackupResult> {
  if (!isAutoBackupSupported()) return 'unsupported'
  const { settings, initialized } = useStore.getState()
  if (!settings.autoBackupFolder || !initialized) return 'off'
  if (!force && !autoBackupDue(settings.autoBackupLastAt, Date.now())) return 'not-due'
  try {
    let folder: BackupFolder
    if (isNative())
      folder = await nativeBackupFolder() // the app's own files need no permission
    else {
      const dir = await get<FolderHandle>(FOLDER_KEY)
      if (!dir) return 'off'
      let perm = await dir.queryPermission({ mode: 'readwrite' })
      if (perm !== 'granted' && interactive) perm = await dir.requestPermission({ mode: 'readwrite' })
      if (perm !== 'granted') {
        useUI.getState().set({ autoBackupStatus: 'needs-permission' })
        return 'needs-permission'
      }
      folder = dir
    }
    await writeBackupToFolder(folder, backupJson(), todayISO())
    const now = Date.now()
    markBackedUp(now, { autoBackupLastAt: now })
    useUI.getState().set({ autoBackupStatus: null })
    return 'written'
  } catch {
    useUI.getState().set({ autoBackupStatus: 'error' })
    return 'error'
  }
}

/** Lets the user pick a folder (needs a click) and writes the first backup right away. */
export async function chooseBackupFolder(): Promise<AutoBackupResult | 'cancelled'> {
  if (isNative()) {
    useStore.getState().updateSettings({ autoBackupFolder: `Documents/${NATIVE_BACKUP_DIR}`, autoBackupLastAt: undefined })
    return runAutoBackup({ force: true })
  }
  try {
    const picker = (window as unknown as { showDirectoryPicker(o: object): Promise<FolderHandle> }).showDirectoryPicker
    const dir = await picker({ mode: 'readwrite', id: 'openmacro-backups' })
    await set(FOLDER_KEY, dir)
    useStore.getState().updateSettings({ autoBackupFolder: dir.name, autoBackupLastAt: undefined })
    return await runAutoBackup({ interactive: true, force: true })
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') return 'cancelled'
    useUI.getState().set({ autoBackupStatus: 'error' })
    return 'error'
  }
}

/**
 * Turns the weekly backup off. Returns the "Undo": the folder settings are device-local (the store checkpoint does
 * not cover them) and the browser's folder handle lives under its own key, so both are put back here.
 */
export async function disableAutoBackup(): Promise<() => Promise<void>> {
  const { autoBackupFolder, autoBackupLastAt } = useStore.getState().settings
  const status = useUI.getState().autoBackupStatus
  const handle = await get<FolderHandle>(FOLDER_KEY).catch(() => undefined)
  await del(FOLDER_KEY).catch(() => {})
  useStore.getState().updateSettings({ autoBackupFolder: undefined, autoBackupLastAt: undefined })
  useUI.getState().set({ autoBackupStatus: null })
  return async () => {
    if (handle) await set(FOLDER_KEY, handle).catch(() => {})
    useStore.getState().updateSettings({ autoBackupFolder, autoBackupLastAt })
    useUI.getState().set({ autoBackupStatus: status })
  }
}
