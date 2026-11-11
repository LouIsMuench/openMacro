import type { ComponentType, ReactNode, SVGProps } from 'react'
import type { ThemeChoice } from '../lib/theme'
import { IconBack, IconBurger, IconCalendar, IconChef, IconChevron, IconCopy, IconHeart, IconScale, IconSettings, IconUpload } from '../components/icons'
import { BackupReminder } from '../components/BackupReminder'
import { I18N_READY, LANGS, locale, t, type TKey } from '../i18n'
import { DEFAULT_WATER_GOAL_ML } from '../lib/water'
import { useStore } from '../store/useStore'
import { useUI, type MorePage } from '../store/useUI'
import { FoodManager } from './FoodManager'
import {
  Algorithm,
  Backup,
  DeviceSettings,
  ErrorLogSettings,
  HealthSettings,
  TrackerImport,
  OpenGymImport,
  ReminderSettingsPage,
  SyncSettings,
  DailyWeightSetting,
} from './Settings'

type Icon = ComponentType<SVGProps<SVGSVGElement>>

const PAGES: { page: Exclude<MorePage, null>; title: TKey; subtitle: TKey; Icon: Icon; render(): ReactNode; data?: true }[] = [
  { page: 'foods', title: 'Foods & Recipes', subtitle: 'Search, merge duplicates, delete', Icon: IconChef, render: () => <FoodManager />, data: true },
  {
    page: 'import',
    title: 'Import Data',
    subtitle: 'Cronometer, MyFitnessPal, Lose It, OpenGym and compatible spreadsheet exports',
    Icon: IconUpload,
    render: () => (
      <>
        <TrackerImport />
        <OpenGymImport />
      </>
    ),
  },
  { page: 'backup', title: 'Backup', subtitle: 'Export & restore JSON', Icon: IconCopy, render: () => <Backup /> },
  {
    page: 'health',
    title: 'Health Connect',
    subtitle: 'Steps, weight, body fat, workouts',
    Icon: IconHeart,
    render: () => (
      <>
        <HealthSettings />
        <DailyWeightSetting />
      </>
    ),
  },
  { page: 'reminders', title: 'Reminders', subtitle: 'Weigh-in, logging, check-in', Icon: IconCalendar, render: () => <ReminderSettingsPage /> },
  { page: 'sync', title: 'Storage & Sync', subtitle: 'Local or self-hosted server', Icon: IconSettings, render: () => <SyncSettings /> },
  { page: 'algorithm', title: 'Algorithm', subtitle: 'Expenditure parameters', Icon: IconSettings, render: () => <Algorithm /> },
  {
    page: 'device',
    title: 'Device & Data',
    subtitle: 'Storage, reset, error log',
    Icon: IconSettings,
    render: () => (
      <>
        <DeviceSettings />
        <ErrorLogSettings />
      </>
    ),
  },
]

export function More() {
  const page = useUI((s) => s.morePage)
  const set = useUI((s) => s.set)
  const current = PAGES.find((p) => p.page === page)

  return (
    <div className="min-h-dvh pb-dock-12">
      <header className="pt-safe material sticky top-0 z-20">
        <div className="mx-auto flex max-w-xl items-center px-2 pb-2 pt-3">
          {current ? (
            <>
              <button className="rounded-full p-2" onClick={() => set({ morePage: null })} aria-label={t('Back')}>
                <IconBack width={24} height={24} />
              </button>
              <h1 className="min-w-0 flex-1 truncate pl-1 text-section font-semibold">{t(current.title)}</h1>
            </>
          ) : (
            <div className="px-2 pt-1">
              <div className="text-micro uppercase tracking-wider text-muted">openMacro</div>
              <h1 className="text-title font-[650] tracking-tight">{t('More')}</h1>
            </div>
          )}
        </div>
      </header>
      <main className="mx-auto max-w-xl space-y-3 px-4">
        {current ? (
          current.render()
        ) : (
          <>
            <HealthStatusRow />
            <BackupReminder />
            <h2 className="px-1 pt-1 text-label font-semibold text-muted">{t('Your Data')}</h2>
            <section className="divide-y divide-line rounded-card bg-surface">
              {(
                [
                  ['nutrition', t('Nutrition Data'), t('Review days, mark (in)complete'), IconBurger],
                  ['weights', t('Scale Weight'), t('Add, correct, delete weigh-ins'), IconScale],
                ] as const
              ).map(([d, title, subtitle, Icon]) => (
                <button
                  key={d}
                  onClick={() => useUI.getState().openDetail(d)}
                  className="flex w-full items-center gap-4 px-4 py-4 text-left active:bg-surface-2"
                >
                  <span className="grid h-10 w-10 place-items-center rounded-full bg-surface-2">
                    <Icon width={20} height={20} />
                  </span>
                  <span className="flex-1">
                    <span className="block text-body">{title}</span>
                    <span className="block text-label text-muted">{subtitle}</span>
                  </span>
                  <IconChevron width={20} height={20} className="text-muted" />
                </button>
              ))}
              {PAGES.filter((p) => p.data).map(({ page: p, title, subtitle, Icon }) => (
                <button key={p} onClick={() => set({ morePage: p })} className="flex w-full items-center gap-4 px-4 py-4 text-left active:bg-surface-2">
                  <span className="grid h-10 w-10 place-items-center rounded-full bg-surface-2">
                    <Icon width={20} height={20} />
                  </span>
                  <span className="flex-1">
                    <span className="block text-body">{t(title)}</span>
                    <span className="block text-label text-muted">{t(subtitle)}</span>
                  </span>
                  <IconChevron width={20} height={20} className="text-muted" />
                </button>
              ))}
            </section>
            <h2 className="px-1 pt-3 text-label font-semibold text-muted">{t('Settings')}</h2>
            <section className="divide-y divide-line rounded-card bg-surface">
              {PAGES.filter((p) => !p.data).map(({ page: p, title, subtitle, Icon }) => (
                <button key={p} onClick={() => set({ morePage: p })} className="flex w-full items-center gap-4 px-4 py-4 text-left active:bg-surface-2">
                  <span className="grid h-10 w-10 place-items-center rounded-full bg-surface-2">
                    <Icon width={20} height={20} />
                  </span>
                  <span className="flex-1">
                    <span className="block text-body">{t(title)}</span>
                    <span className="block text-label text-muted">{t(subtitle)}</span>
                  </span>
                  <IconChevron width={20} height={20} className="text-muted" />
                </button>
              ))}
            </section>
            <ThemeRow />
            <WaterSettingsRow />
            <EnergyUnitRow />
            <UnitSystemRow />
            <KeyboardRow />
            {I18N_READY && <LanguageRow />}
          </>
        )}
      </main>
    </div>
  )
}

/**
 * Health Connect status at the very top of More — only when Health Connect is switched on. Replaces the toast
 * that used to appear on every app start; tapping opens the Health Connect page.
 */
function HealthStatusRow() {
  const enabled = useStore((s) => !!s.settings.healthEnabled)
  const lastAt = useStore((s) => s.settings.healthLastSyncAt)
  const status = useUI((s) => s.healthStatus)
  if (!enabled) return null
  const ok = status?.ok !== false
  const when = lastAt
    ? new Date(lastAt).toDateString() === new Date().toDateString()
      ? new Date(lastAt).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' })
      : new Date(lastAt).toLocaleDateString(locale(), { day: 'numeric', month: 'short' })
    : null
  return (
    <button
      onClick={() => useUI.getState().set({ morePage: 'health' })}
      className="flex w-full items-center gap-3 rounded-card bg-surface px-4 py-3 text-left active:bg-surface-2"
    >
      <span aria-hidden className={`h-2.5 w-2.5 shrink-0 rounded-full ${ok ? 'bg-text' : 'border-2 border-text'}`} />
      <span className="min-w-0 flex-1">
        <span className="block text-body">{ok ? t('Health Connect connected') : t('Health Connect: check permissions')}</span>
        <span className="block truncate text-label text-muted">
          {ok
            ? [when ? t('Synced {time}', { time: when }) : t('not imported yet'), status?.text].filter(Boolean).join(' · ')
            : t('The last import did not work. Tap to check the connection.')}
        </span>
      </span>
      <IconChevron width={20} height={20} className="text-muted" />
    </button>
  )
}

/** Language switch (device-local setting; the whole UI re-renders in the new language). */
function LanguageRow() {
  const current = useStore((s) => s.settings.language)
  return (
    <section className="flex items-center justify-between rounded-card bg-surface px-4 py-3">
      <span className="text-body">{t('Language')}</span>
      <select
        className="field !w-auto !py-1.5"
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
    </section>
  )
}

/** Appearance: classic or brand colours, following the system or fixed (device-local setting). */
function ThemeRow() {
  const current = useStore((s) => s.settings.theme) ?? 'system'
  return (
    <section className="flex items-center justify-between rounded-card bg-surface px-4 py-3">
      <span className="text-body">{t('Appearance')}</span>
      <select
        className="field !w-auto !py-1.5"
        aria-label={t('Appearance')}
        value={current}
        onChange={(e) => useStore.getState().updateSettings({ theme: e.target.value as ThemeChoice })}
      >
        <optgroup label={t('Classic')}>
          <option value="system">{t('Automatic')}</option>
          <option value="dark">{t('Dark')}</option>
          <option value="light">{t('Light')}</option>
        </optgroup>
        <optgroup label={t('Brand')}>
          <option value="brand">{t('Brand · automatic')}</option>
          <option value="navy">{t('Navy (dark)')}</option>
          <option value="sand">{t('Sand (light)')}</option>
        </optgroup>
      </select>
    </section>
  )
}

/** Optional water tracking: on/off and daily goal (synced setting). */
function WaterSettingsRow() {
  const enabled = useStore((s) => !!s.settings.waterEnabled)
  const goal = useStore((s) => s.settings.waterGoalMl) ?? DEFAULT_WATER_GOAL_ML
  const { updateSettings } = useStore.getState()
  return (
    <section className="flex items-center gap-3 rounded-card bg-surface px-4 py-3">
      <span className="flex-1 text-body">{t('Water tracking')}</span>
      {enabled && (
        <label className="flex items-center gap-1 text-label text-muted">
          <input
            className="field !w-20 !py-1 text-right tabular-nums"
            inputMode="numeric"
            aria-label={t('Daily water goal (ml)')}
            defaultValue={String(goal)}
            onBlur={(e) => {
              const v = Number(e.target.value.replace(/\D/g, ''))
              if (v >= 250 && v <= 10000) updateSettings({ waterGoalMl: v })
            }}
          />
          ml
        </label>
      )}
      <input
        type="checkbox"
        role="switch"
        aria-checked={enabled}
        checked={enabled}
        aria-label={t('Water tracking')}
        className="h-5 w-5 accent-[var(--color-accent)]"
        onChange={(e) => updateSettings({ waterEnabled: e.target.checked })}
      />
    </section>
  )
}

/** Body weight in kg or lb, height in cm or feet + inches (all data stays metric). */
function UnitSystemRow() {
  const system = useStore((s) => s.settings.unitSystem) ?? 'metric'
  return (
    <section className="flex items-center justify-between rounded-card bg-surface px-4 py-3">
      <span className="text-body">{t('Units')}</span>
      <select
        className="field !w-auto !py-1.5"
        aria-label={t('Units')}
        value={system}
        onChange={(e) => useStore.getState().updateSettings({ unitSystem: e.target.value === 'imperial' ? 'imperial' : undefined })}
      >
        <option value="metric">{t('Metric (kg, cm)')}</option>
        <option value="imperial">{t('Imperial (lb, ft)')}</option>
      </select>
    </section>
  )
}

/** Amount entry: in-app numpad (touch devices) or the system keyboard (device-local setting). */
function KeyboardRow() {
  const choice = useStore((s) => s.settings.keyboard) ?? 'app'
  return (
    <section className="flex items-center justify-between rounded-card bg-surface px-4 py-3">
      <span className="text-body">{t('Number entry')}</span>
      <select
        className="field !w-auto !py-1.5"
        aria-label={t('Number entry')}
        value={choice}
        onChange={(e) => useStore.getState().updateSettings({ keyboard: e.target.value === 'system' ? 'system' : undefined })}
      >
        <option value="app">{t('App numpad')}</option>
        <option value="system">{t('System keyboard')}</option>
      </select>
    </section>
  )
}

/** Energy unit for display and input (all data stays in kcal). */
function EnergyUnitRow() {
  const unit = useStore((s) => s.settings.energyUnit) ?? 'kcal'
  return (
    <section className="flex items-center justify-between rounded-card bg-surface px-4 py-3">
      <span className="text-body">{t('Energy unit')}</span>
      <select
        className="field !w-auto !py-1.5"
        aria-label={t('Energy unit')}
        value={unit}
        onChange={(e) => useStore.getState().updateSettings({ energyUnit: e.target.value === 'kJ' ? 'kJ' : undefined })}
      >
        <option value="kcal">kcal</option>
        <option value="kJ">kJ</option>
      </select>
    </section>
  )
}
