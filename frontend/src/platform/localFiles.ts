import { t } from '../i18n'
import { downloadFile, isNative, NATIVE_BACKUP_DIR, nativeBackupFolder } from './index'

/** Saving and reading files on the device (backups, CSV). Loaded on demand: only Settings and the backup action use it. */

/**
 * Saves a file on this device without the share sheet: in the app into Documents/openMacro (next to the automatic
 * backups, survives uninstalling); in the browser as a direct download (Downloads folder). Returns where it went.
 */
export async function saveFileLocally(name: string, contents: string, mime = 'application/json'): Promise<string> {
  if (isNative()) {
    const folder = await nativeBackupFolder()
    const file = await (await folder.getFileHandle(name, { create: true })).createWritable()
    await file.write(contents)
    await file.close()
    return `${folder.name}/${name}`
  }
  downloadFile(name, new Blob([contents], { type: mime }))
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
