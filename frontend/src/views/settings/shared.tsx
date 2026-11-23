import type { ReactNode } from 'react'
import { LANGS, t } from '../../i18n'
import { Chip } from '../../components/ui/Chip'
import { weekdays } from '../strategy/shared'
import { useStore } from '../../store/useStore'

export function Section({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <section className="rounded-card border border-line bg-surface p-4">
      <h2 className="text-body font-semibold">{title}</h2>
      {subtitle && <p className="mb-3 text-label text-muted">{subtitle}</p>}
      <div className={subtitle ? '' : 'mt-3'}>{children}</div>
    </section>
  )
}

/** Weekday of the weekly check-in (0 = Monday … 6 = Sunday) as seven chips. Used by Onboarding and More. */
export function CheckInDayChips({ value, onChange }: { value: number; onChange(day: number): void }) {
  return (
    <div className="grid grid-cols-7 gap-1" role="radiogroup" aria-label={t('Check-in day')}>
      {weekdays('dayName').map((name, i) => (
        <Chip key={name} kind="value" radio selected={value === i} onClick={() => onChange(i)} className="justify-center !px-0">
          {name}
        </Chip>
      ))}
    </div>
  )
}

/** Language (device-local; a long, rarely changed list → the one place for a select). Used by Onboarding and More. */
export function LanguageSelect() {
  const current = useStore((s) => s.settings.language)
  return (
    <select
      className="field !w-auto"
      aria-label={t('Language')}
      value={current ?? ''}
      onChange={(e) => useStore.getState().updateSettings({ language: (e.target.value || undefined) as 'en' | 'de' | undefined })}
    >
      <option value="">{t('Automatic')}</option>
      {LANGS.map((l) => (
        <option key={l.id} value={l.id}>
          {l.label}
        </option>
      ))}
    </select>
  )
}
