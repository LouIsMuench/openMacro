import { todayISO } from '../lib/dates'
import { DEFAULT_REMINDERS, nextCheckInDate, planReminders, REMINDER_IDS, type ReminderSettings } from '../lib/reminders'
import { onLangChange } from '../i18n'
import { isNative } from '../platform'
import { useStore } from './useStore'

/**
 * Local notifications (Android app): weigh-in in the morning, logging in the evening, check-in day.
 * Inexact alarms on purpose – no "exact alarm" permission, a few minutes' delay doesn't matter.
 */
// Module, not the plugin object (a plugin returned from an async function is treated as a thenable).
const plugin = () => import('@capacitor/local-notifications')

export const remindersOf = (s: { settings: { reminders?: ReminderSettings } }) => s.settings.reminders ?? DEFAULT_REMINDERS

/** Asks for the notification permission (Android 13+) when needed. */
export async function ensureNotificationPermission(): Promise<boolean> {
  const { LocalNotifications: LN } = await plugin()
  let p = await LN.checkPermissions()
  if (p.display === 'prompt' || p.display === 'prompt-with-rationale') p = await LN.requestPermissions()
  return p.display === 'granted'
}

/** Replaces all openMacro reminders with the current choices. */
export async function applyReminders(): Promise<void> {
  if (!isNative()) return
  const { LocalNotifications: LN } = await plugin()
  const { settings, targets } = useStore.getState()
  const planned = planReminders(remindersOf({ settings }), nextCheckInDate(targets?.setOn, todayISO(), settings.checkInWeekday))
  await LN.cancel({ notifications: Object.values(REMINDER_IDS).map((id) => ({ id })) })
  if (!planned.length) return
  await LN.schedule({
    notifications: planned.map((r) => ({
      id: r.id,
      title: r.title,
      body: r.body,
      schedule: { on: { hour: r.hour, minute: r.minute, ...(r.weekday ? { weekday: r.weekday } : {}) }, allowWhileIdle: true },
      isExactNotification: false,
    })),
  })
}

/** Saves the choices (device-local) and reschedules. Returns false when notifications are not allowed. */
export async function setReminders(patch: Partial<ReminderSettings>): Promise<boolean> {
  const next = { ...remindersOf(useStore.getState()), ...patch }
  const turningOn = Object.values(patch).some((v) => v != null)
  if (turningOn && !(await ensureNotificationPermission())) return false
  useStore.getState().updateSettings({ reminders: next })
  await applyReminders()
  return true
}

/**
 * At start, after every check-in or a new check-in weekday (the reminder's weekday may move) and when the app language changes
 * (titles and texts are translated when they are scheduled). Returns a function that stops listening.
 */
export function installReminders(): () => void {
  if (!isNative()) return () => {}
  const reapply = () =>
    void applyReminders().catch(() => {
      /* permission revoked – the settings page shows the state */
    })
  reapply()
  let setOn = useStore.getState().targets?.setOn
  let weekday = useStore.getState().settings.checkInWeekday
  const unsubStore = useStore.subscribe((s) => {
    if (s.targets?.setOn === setOn && s.settings.checkInWeekday === weekday) return
    setOn = s.targets?.setOn
    weekday = s.settings.checkInWeekday
    reapply()
  })
  // Fires once the new language is active (dictionary loaded), so t() already returns the new texts.
  const unsubLang = onLangChange(reapply)
  return () => {
    unsubStore()
    unsubLang()
  }
}
