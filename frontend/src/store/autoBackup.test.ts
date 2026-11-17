import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

// In-memory idb-keyval (folder handles hold functions, which real IndexedDB fakes can't clone).
const kv = new Map<string, unknown>()
vi.mock('idb-keyval', () => ({
  get: async (k: string) => kv.get(k),
  set: async (k: string, v: unknown) => void kv.set(k, v),
  del: async (k: string) => void kv.delete(k),
  clear: async () => kv.clear(),
}))

const { runAutoBackup, disableAutoBackup } = await import('./autoBackup')
const { useStore } = await import('./useStore')
const { useUI } = await import('./useUI')

function fakeFolder(permission: PermissionState) {
  const files = new Map<string, string>()
  const dir = {
    name: 'Drive/Backups',
    permission,
    queryPermission: async () => dir.permission,
    requestPermission: async () => (dir.permission = 'granted'),
    getFileHandle: async (name: string) => ({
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
    removeEntry: async (name: string) => {
      files.delete(name)
    },
    async *keys() {
      yield* files.keys()
    },
  }
  return { dir, files }
}

beforeAll(() => {
  ;(globalThis as Record<string, unknown>).window ??= globalThis
  ;(globalThis as Record<string, unknown>).showDirectoryPicker = () => {}
  useStore
    .getState()
    .completeOnboarding({ sex: 'male', ageYears: 30, heightCm: 180, weightKg: 80, activity: 'light', goalRatePctPerWeek: 0, date: '2026-11-01' })
})

// Every test starts without a folder and without a past backup (the store and kv are shared module state).
beforeEach(() => {
  kv.delete('openmacro_backup_folder')
  useStore.getState().updateSettings({ autoBackupFolder: undefined, autoBackupLastAt: undefined, lastBackupAt: undefined })
  useUI.getState().set({ autoBackupStatus: null })
})

describe('automatic folder backup', () => {
  it('is off until a folder is chosen', async () => {
    expect(await runAutoBackup()).toBe('off')
  })

  it('writes weekly into the folder and counts as a backup', async () => {
    const { dir, files } = fakeFolder('granted')
    kv.set('openmacro_backup_folder', dir)
    useStore.getState().updateSettings({ autoBackupFolder: dir.name })

    expect(await runAutoBackup()).toBe('written')
    const [name] = [...files.keys()]
    expect(name).toMatch(/^openmacro-backup-\d{4}-\d{2}-\d{2}\.json$/)
    expect(JSON.parse(files.get(name)!).initialized).toBe(true)
    expect(useStore.getState().settings.lastBackupAt).toBeTypeOf('number')
    expect(await runAutoBackup()).toBe('not-due')
  })

  it('asks for permission again only on a user action', async () => {
    const { dir } = fakeFolder('prompt')
    kv.set('openmacro_backup_folder', dir)
    useStore.getState().updateSettings({ autoBackupFolder: dir.name })
    expect(await runAutoBackup({ force: true })).toBe('needs-permission')
    expect(useUI.getState().autoBackupStatus).toBe('needs-permission')
    expect(await runAutoBackup({ force: true, interactive: true })).toBe('written')
    expect(useUI.getState().autoBackupStatus).toBeNull()
  })

  it('turning it off forgets the folder', async () => {
    const { dir } = fakeFolder('granted')
    kv.set('openmacro_backup_folder', dir)
    useStore.getState().updateSettings({ autoBackupFolder: dir.name })
    await disableAutoBackup()
    expect(kv.has('openmacro_backup_folder')).toBe(false)
    expect(useStore.getState().settings.autoBackupFolder).toBeUndefined()
  })
})
