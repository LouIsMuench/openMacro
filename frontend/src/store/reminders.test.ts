import 'fake-indexeddb/auto'
import { afterEach, describe, expect, it, vi } from 'vitest'

const schedule = vi.fn(async (_: { notifications: { id: number; title: string }[] }) => ({}))
vi.mock('../platform', () => ({ isNative: () => true }))
vi.mock('@capacitor/local-notifications', () => ({
  LocalNotifications: { schedule, cancel: vi.fn(async () => {}), checkPermissions: vi.fn(async () => ({ display: 'granted' })) },
}))

const { loadLang, setLang } = await import('../i18n')
const { useStore } = await import('./useStore')
const { installReminders } = await import('./reminders')

afterEach(() => setLang('en'))

describe('installReminders', () => {
  it('reschedules with translated texts when the app language changes', async () => {
    useStore.getState().updateSettings({ reminders: { weighIn: '07:30', log: null, checkIn: null } })
    const stop = installReminders()
    await vi.waitFor(() => expect(schedule).toHaveBeenCalledTimes(1))
    expect(schedule.mock.calls[0][0].notifications[0].title).toBe('Morning weigh-in')

    await loadLang('de')
    setLang('de')
    await vi.waitFor(() => expect(schedule).toHaveBeenCalledTimes(2))
    expect(schedule.mock.calls[1][0].notifications[0].title).toBe('Morgens wiegen')

    stop()
    setLang('en')
    await new Promise((r) => setTimeout(r, 10))
    expect(schedule).toHaveBeenCalledTimes(2) // no longer listening
  })
})
