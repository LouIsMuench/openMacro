import { backupFileName } from './backup'
import type { ISODate } from './types'

/** Automatic folder backups: weekly, keeping the newest eight files. */
export const AUTO_BACKUP_INTERVAL_DAYS = 7
export const AUTO_BACKUP_KEEP = 8
const NAME = /^openmacro-backup-(\d{4}-\d{2}-\d{2})\.json$/

export const autoBackupDue = (lastAt: number | undefined, now: number, intervalDays = AUTO_BACKUP_INTERVAL_DAYS) =>
  !lastAt || now - lastAt >= intervalDays * 86_400_000

/** Backup files in a folder listing that should be deleted (all but the newest `keep`; other files untouched). */
export function backupsToPrune(names: string[], keep = AUTO_BACKUP_KEEP): string[] {
  return names
    .filter((n) => NAME.test(n))
    .sort((a, b) => b.localeCompare(a)) // ISO dates sort chronologically
    .slice(keep)
}

/** The subset of FileSystemDirectoryHandle we use (so tests can pass a fake). */
export interface BackupFolder {
  name: string
  getFileHandle(name: string, opts: { create: true }): Promise<{ createWritable(): Promise<{ write(data: string): Promise<void>; close(): Promise<void> }> }>
  removeEntry(name: string): Promise<void>
  keys(): AsyncIterable<string>
}

/** Writes today's backup into the folder (same-day runs overwrite) and prunes old ones. */
export async function writeBackupToFolder(
  dir: BackupFolder,
  json: string,
  today: ISODate,
  keep = AUTO_BACKUP_KEEP,
): Promise<{ file: string; removed: string[] }> {
  const file = backupFileName(today)
  const writable = await (await dir.getFileHandle(file, { create: true })).createWritable()
  await writable.write(json)
  await writable.close()
  const names: string[] = []
  for await (const n of dir.keys()) names.push(n)
  const removed = backupsToPrune(names, keep)
  for (const n of removed) await dir.removeEntry(n)
  return { file, removed }
}
