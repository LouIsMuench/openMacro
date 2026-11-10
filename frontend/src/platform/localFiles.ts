import { t } from '../i18n'
import { isNative, NATIVE_BACKUP_DIR } from './index'

/** Saving and reading files on the device (backups, CSV). Loaded on demand: only Settings and the backup action use it. */

/**
 * Saves a file on this device without the share sheet: in the app into Documents/openMacro (next to the automatic
 * backups, survives uninstalling); in the browser as a direct download (Downloads folder). Returns where it went, or null when cancelled.
 */
export async function saveFileLocally(name: string, contents: string, mime = 'application/json'): Promise<string | null> {
  if (isNative()) {
    const { Filesystem, Directory, Encoding } = await import('@capacitor/filesystem')
    const dir = { directory: Directory.Documents }
    await Filesystem.mkdir({ ...dir, path: NATIVE_BACKUP_DIR, recursive: true }).catch(() => {}) // exists already
    await Filesystem.writeFile({ ...dir, path: `${NATIVE_BACKUP_DIR}/${name}`, data: contents, encoding: Encoding.UTF8 })
    return `Documents/${NATIVE_BACKUP_DIR}/${name}`
  }
  const url = URL.createObjectURL(new Blob([contents], { type: mime }))
  const a = Object.assign(document.createElement('a'), { href: url, download: name })
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
  return t('Downloads/{name}', { name })
}

/** JSON backups in the app's folder Documents/openMacro, newest first (Android app; empty in the browser). */
export async function listLocalBackups(): Promise<{ name: string; mtime: number }[]> {
  if (!isNative()) return []
  const { Filesystem, Directory } = await import('@capacitor/filesystem')
  try {
    const { files } = await Filesystem.readdir({ directory: Directory.Documents, path: NATIVE_BACKUP_DIR })
    return files
      .filter((f) => f.type === 'file' && f.name.endsWith('.json'))
      .map((f) => ({ name: f.name, mtime: Number(f.mtime) || 0 }))
      .sort((a, b) => b.mtime - a.mtime || b.name.localeCompare(a.name))
  } catch {
    return [] // folder not created yet
  }
}

/** Reads one file from Documents/openMacro (Android app). */
export async function readLocalBackup(name: string): Promise<string> {
  const { Filesystem, Directory, Encoding } = await import('@capacitor/filesystem')
  const { data } = await Filesystem.readFile({ directory: Directory.Documents, path: `${NATIVE_BACKUP_DIR}/${name}`, encoding: Encoding.UTF8 })
  return typeof data === 'string' ? data : await data.text()
}
