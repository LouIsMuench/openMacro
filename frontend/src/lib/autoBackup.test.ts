import { describe, expect, it } from 'vitest'
import { autoBackupDue, backupsToPrune, writeBackupToFolder, type BackupFolder } from './autoBackup'

function fakeFolder(initial: Record<string, string> = {}) {
  const files = new Map(Object.entries(initial))
  const dir: BackupFolder = {
    name: 'Backups',
    getFileHandle: async (name) => ({
      createWritable: async () => {
        let buf = ''
        return {
          write: async (d: string) => {
            buf += d
          },
          close: async () => {
            files.set(name, buf)
          },
        }
      },
    }),
    removeEntry: async (name) => {
      files.delete(name)
    },
    async *keys() {
      yield* files.keys()
    },
  }
  return { dir, files }
}

describe('automatic folder backups', () => {
  it('is due weekly', () => {
    const now = Date.UTC(2026, 10, 5)
    expect(autoBackupDue(undefined, now)).toBe(true)
    expect(autoBackupDue(now - 6 * 86_400_000, now)).toBe(false)
    expect(autoBackupDue(now - 7 * 86_400_000, now)).toBe(true)
  })

  it('prunes only old openMacro backups', () => {
    const names = ['openmacro-backup-2026-10-01.json', 'notes.txt', 'openmacro-backup-2026-11-01.json', 'openmacro-backup-2026-10-15.json']
    expect(backupsToPrune(names, 2)).toEqual(['openmacro-backup-2026-10-01.json'])
    expect(backupsToPrune(names, 8)).toEqual([])
  })

  it('writes today’s file, overwrites same-day runs and keeps the newest', async () => {
    const { dir, files } = fakeFolder({
      'openmacro-backup-2026-10-01.json': 'old',
      'openmacro-backup-2026-10-08.json': 'old',
      'my-notes.txt': 'keep me',
    })
    const r = await writeBackupToFolder(dir, '{"a":1}', '2026-11-05', 2)
    expect(r).toEqual({ file: 'openmacro-backup-2026-11-05.json', removed: ['openmacro-backup-2026-10-01.json'] })
    await writeBackupToFolder(dir, '{"a":2}', '2026-11-05', 2)
    expect(files.get('openmacro-backup-2026-11-05.json')).toBe('{"a":2}')
    expect([...files.keys()].sort()).toEqual(['my-notes.txt', 'openmacro-backup-2026-10-08.json', 'openmacro-backup-2026-11-05.json'])
  })
})
