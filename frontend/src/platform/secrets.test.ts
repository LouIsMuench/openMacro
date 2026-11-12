import 'fake-indexeddb/auto'
import { clear, get } from 'idb-keyval'
import { beforeEach, describe, expect, it } from 'vitest'
import { deriveSeries, toPortable } from '../lib/appState'
import { writeBackupToFolder, type BackupFolder } from '../lib/autoBackup'
import { daysCsv, foodLogCsv } from '../lib/csvExport'
import { STORAGE_KEY } from '../store/storage'
import { createAppStore, selectData, whenHydrated } from '../store/useStore'
import { clearAiKey, forgetSessionKeyForTests, getAiKey, maskKey, onAiKeyChange, SECRET_IDB_KEY, setAiKey } from './secrets'

const KEY = 'sk-test-123456'

beforeEach(async () => {
  forgetSessionKeyForTests()
  await clear()
})

describe('AI key store (browser)', () => {
  it('saves, reads and deletes the key in its own IndexedDB entry', async () => {
    expect(await getAiKey()).toBeNull()
    await setAiKey(`  ${KEY} `)
    expect(await getAiKey()).toBe(KEY)
    expect(await get(SECRET_IDB_KEY)).toBe(KEY)
    forgetSessionKeyForTests() // a reload: still there
    expect(await getAiKey()).toBe(KEY)
    await clearAiKey()
    expect(await getAiKey()).toBeNull()
    expect(await get(SECRET_IDB_KEY)).toBeUndefined()
  })

  it('"only for this session" keeps it in memory and removes a stored key', async () => {
    await setAiKey('sk-stored-000000')
    await setAiKey(KEY, { sessionOnly: true })
    expect(await getAiKey()).toBe(KEY)
    expect(await get(SECRET_IDB_KEY)).toBeUndefined()
    forgetSessionKeyForTests() // after a reload it is gone
    expect(await getAiKey()).toBeNull()
  })

  it('tells listeners when a key appears or disappears', async () => {
    const seen: boolean[] = []
    const off = onAiKeyChange((has) => seen.push(has))
    await setAiKey(KEY)
    await clearAiKey()
    off()
    await setAiKey(KEY)
    expect(seen).toEqual([true, false])
  })

  it('masks the key', () => {
    expect(maskKey('sk-ant-abc123wxyz')).toBe('sk-…wxyz')
    expect(maskKey('or-key-abcdwxyz')).toBe('…wxyz')
    expect(maskKey('short')).toBe('…')
  })
})

describe('the key never leaves the device with the data', () => {
  it('is not in the backup, the portable state, the automatic backup, the CSV exports or the stored app state', async () => {
    const store = createAppStore()
    await whenHydrated(store)
    store.getState().completeOnboarding({
      sex: 'male',
      ageYears: 30,
      heightCm: 180,
      weightKg: 80,
      activity: 'moderate',
      goalRatePctPerWeek: -0.5,
      date: '2026-11-04',
    })
    store.getState().updateSettings({ ai: { enabled: true, baseUrl: 'https://openrouter.ai/api/v1', consentAt: 1 } })
    await setAiKey(KEY)

    const backup = JSON.stringify(store.getState().exportBackup())
    const portable = JSON.stringify(toPortable(selectData(store.getState())))
    const files = new Map<string, string>()
    const folder: BackupFolder = {
      name: 'test',
      getFileHandle: async (name) => ({
        createWritable: async () => ({
          write: async (data: string) => void files.set(name, data),
          close: async () => {},
        }),
      }),
      removeEntry: async () => {},
      keys: async function* () {
        yield* files.keys()
      },
    }
    await writeBackupToFolder(folder, JSON.stringify(store.getState().exportBackup()), '2026-11-12')
    const data = selectData(store.getState())
    const csv = daysCsv(deriveSeries(data, '2026-11-12')) + foodLogCsv(data.foodLogs)
    await new Promise((r) => setTimeout(r, 400)) // the store writes in batches
    const stored = JSON.stringify(await get(STORAGE_KEY))

    for (const out of [backup, portable, [...files.values()].join(''), csv, stored]) expect(out).not.toContain(KEY)
    // The AI settings themselves stay on this device too
    expect(backup).not.toContain('openrouter')
    expect(await getAiKey()).toBe(KEY)
  })
})
