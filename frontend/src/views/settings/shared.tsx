import type { ReactNode } from 'react'
import { LANGS, t } from '../../i18n'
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
