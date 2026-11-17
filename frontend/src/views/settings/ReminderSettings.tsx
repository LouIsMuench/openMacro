import { useState } from 'react'
import { isNative } from '../../platform'
import { remindersOf, setReminders } from '../../store/reminders'
import { SUGGESTED_TIMES, type ReminderSettings } from '../../lib/reminders'
import { useStore } from '../../store/useStore'
import { t } from '../../i18n'
import { Switch } from '../../components/ui/Switch'
import { Section } from './shared'

/** Reminders (Android app): local notifications at times you choose. */
export function ReminderSettingsPage() {
  const r = useStore((s) => remindersOf(s))
  const [msg, setMsg] = useState<string | null>(null)
  const rows = [
    ['weighIn', t('Morning weigh-in'), t('Daily')],
    ['log', t('Log your day'), t('Daily, in the evening')],
    ['checkIn', t('Weekly check-in'), t('On your check-in day')],
  ] as const
  const update = async (patch: Partial<ReminderSettings>) => {
    const ok = await setReminders(patch)
    setMsg(ok ? null : t('Notifications are not allowed. Allow them for openMacro in the Android settings.'))
  }
  if (!isNative()) {
    return (
      <Section title={t('Reminders')} subtitle={t("Reminders need the Android app – a web page can't send reliable notifications without a push server.")}>
        <p className="text-label text-muted">{t('Install the openMacro APK to get reminders for weighing in, logging and your check-in.')}</p>
      </Section>
    )
  }
  return (
    <Section title={t('Reminders')} subtitle={t('A gentle nudge at the time you choose. Everything stays on this phone.')}>
      <div className="divide-y divide-line">
        {rows.map(([key, title, sub]) => {
          const on = r[key] != null
          return (
            <div key={key} className="flex items-center gap-3 py-3">
              <div className="min-w-0 flex-1">
                <div className="text-body">{title}</div>
                <div className="text-label text-muted">{sub}</div>
              </div>
              {on && (
                <input
                  type="time"
                  className="field !w-28 !py-1.5 text-right tabular-nums"
                  value={r[key] ?? ''}
                  aria-label={t('{name} time', { name: title })}
                  onChange={(e) => e.target.value && void update({ [key]: e.target.value })}
                />
              )}
              <Switch checked={on} label={title} onChange={(checked) => void update({ [key]: checked ? SUGGESTED_TIMES[key] : null })} />
            </div>
          )
        })}
      </div>
      {msg && <p className="mt-2 text-body">{msg}</p>}
    </Section>
  )
}
