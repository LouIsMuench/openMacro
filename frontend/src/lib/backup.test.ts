import { describe, expect, it } from 'vitest'
import { createEmptyData } from './appState'
import { backupFileName, backupReminder, snoozeUntil } from './backup'

const DAY = 86_400_000
const now = Date.UTC(2026, 10, 5, 12)
const base = { ...createEmptyData(), initialized: true, source: 'onboarding' as const, startDate: '2026-11-04' }
const withSettings = (s: Partial<typeof base.settings>, extra: Partial<typeof base> = {}) => ({ ...base, ...extra, settings: { ...base.settings, ...s } })

describe('backup reminder', () => {
  it('waits for data worth saving, but nudges right after an import', () => {
    expect(backupReminder(base, now, '2026-11-05')).toEqual({ due: false, daysSince: null })
    expect(backupReminder({ ...base, startDate: '2026-11-01' }, now, '2026-11-05').due).toBe(true)
    expect(backupReminder({ ...base, source: 'TrackerApp-import' }, now, '2026-11-05').due).toBe(true)
    expect(backupReminder({ ...base, initialized: false, source: 'TrackerApp-import' }, now, '2026-11-05').due).toBe(false)
  })

  it('reminds every two weeks after the last backup', () => {
    expect(backupReminder(withSettings({ lastBackupAt: now - 13 * DAY }), now, '2026-11-05')).toEqual({ due: false, daysSince: 13 })
    expect(backupReminder(withSettings({ lastBackupAt: now - 23 * DAY }), now, '2026-11-05')).toEqual({ due: true, daysSince: 23 })
  })

  it('stays quiet with server sync or while snoozed', () => {
    const old = { lastBackupAt: now - 30 * DAY }
    expect(backupReminder(withSettings({ ...old, syncMode: 'server' }), now, '2026-11-05').due).toBe(false)
    expect(backupReminder(withSettings({ ...old, backupReminderSnoozedUntil: snoozeUntil(now) }), now, '2026-11-05').due).toBe(false)
    expect(backupReminder(withSettings({ ...old, backupReminderSnoozedUntil: snoozeUntil(now - 4 * DAY) }), now, '2026-11-05').due).toBe(true)
  })

  it('names files by date', () => {
    expect(backupFileName('2026-11-05')).toBe('openmacro-backup-2026-11-05.json')
  })
})
