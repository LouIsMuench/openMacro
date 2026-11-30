import type { ComponentType, ReactNode, SVGProps } from 'react'
import { COLOR_KEYS, contrastRatio, resolveTheme, THEME_COLORS, type ColorKey, type ThemeChoice } from '../lib/theme'
import { Notice } from '../components/ui/Notice'
import {
  IconArchive,
  IconBarcode,
  IconBack,
  IconBell,
  IconBurger,
  IconCalendar,
  IconCheck,
  IconChef,
  IconChevron,
  IconDashboard,
  IconDescribe,
  IconDrop,
  IconGlobe,
  IconHeart,
  IconKeypad,
  IconPalette,
  IconPhone,
  IconPin,
  IconSettings,
  IconRuler,
  IconScale,
  IconSearch,
  IconSliders,
  IconSync,
  IconUpload,
} from '../components/icons'
import { ListRow } from '../components/ui/ListRow'
import { OptionTile } from '../components/ui/OptionTile'
import { Segmented } from '../components/Segmented'
import { Switch } from '../components/ui/Switch'
import { LANGS, locale, t, type TKey } from '../i18n'
import { DEFAULT_WATER_GOAL_ML } from '../lib/water'
import { todayISO } from '../lib/dates'
import { fmt0, formatDate } from '../lib/format'
import { useStore } from '../store/useStore'
import { useUI, type MorePage } from '../store/useUI'
import { FoodManager } from './FoodManager'
import { AiSettings } from './settings/AiSettings'
import { OverviewSettings } from './settings/OverviewSettings'
import { DraftNumInput } from '../components/Numpad'
import { useFieldNote } from '../components/useFieldNote'
import { TrackerImport, OpenGymImport } from './settings/ImportSettings'
import { Backup } from './settings/BackupSettings'
import { DailyWeightSetting, HealthSettings } from './settings/HealthSettings'
import { ReminderSettingsPage } from './settings/ReminderSettings'
import { Algorithm } from './settings/AlgorithmSettings'
import { SyncSettings } from './settings/SyncSettings'
import { DeviceSettings, ErrorLogSettings } from './settings/DeviceSettings'
import { CheckInDayChips, LanguageSelect } from './settings/shared'
import { weekdays } from './strategy/shared'

type Icon = ComponentType<SVGProps<SVGSVGElement>>

/** Sub-pages of More, each with its own icon ([M-01]: one icon, one meaning). */
const PAGES: { page: Exclude<MorePage, null>; title: TKey; subtitle?: TKey; Icon: Icon; render(): ReactNode }[] = [
  { page: 'appearance', title: 'Appearance', Icon: IconPalette, render: () => <AppearancePage /> },
  {
    page: 'overview',
    title: 'Overview',
    subtitle: 'Sections and cards: order, show or hide',
    Icon: IconDashboard,
    render: () => <OverviewSettings />,
  },
  { page: 'units', title: 'Units', Icon: IconRuler, render: () => <UnitsPage /> },
  { page: 'logging', title: 'Logging', subtitle: 'Journal, scanning and searching', Icon: IconSettings, render: () => <LoggingPage /> },
  { page: 'checkin', title: 'Check-in day', subtitle: 'Weekday of the weekly check-in', Icon: IconCalendar, render: () => <CheckInDayPage /> },
  { page: 'foods', title: 'Foods & Recipes', subtitle: 'Search, merge duplicates, delete', Icon: IconChef, render: () => <FoodManager /> },
  {
    page: 'import',
    title: 'Import Data',
    subtitle: 'CSV exports of common tracking apps and compatible spreadsheets',
    Icon: IconUpload,
    render: () => (
      <>
        <TrackerImport />
        <OpenGymImport />
      </>
    ),
  },
  { page: 'backup', title: 'Backup', subtitle: 'Export & restore JSON', Icon: IconArchive, render: () => <Backup /> },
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
  { page: 'reminders', title: 'Reminders', subtitle: 'Weigh-in, logging, check-in', Icon: IconBell, render: () => <ReminderSettingsPage /> },
  { page: 'ai', title: 'AI assistant', Icon: IconDescribe, render: () => <AiSettings /> },
  { page: 'sync', title: 'Storage & Sync', subtitle: 'Local or self-hosted server', Icon: IconSync, render: () => <SyncSettings /> },
  { page: 'algorithm', title: 'Algorithm', subtitle: 'Expenditure parameters', Icon: IconSliders, render: () => <Algorithm /> },
  {
    page: 'device',
    title: 'Device & Data',
    subtitle: 'Storage, reset, error log',
    Icon: IconPhone,
    render: () => (
      <>
        <DeviceSettings />
        <ErrorLogSettings />
      </>
    ),
  },
]

const THEME_NAME: Record<ThemeChoice, TKey> = {
  system: 'Automatic',
  brand: 'Brand · automatic',
  dark: 'Dark',
  light: 'Light',
  navy: 'Navy',
  sand: 'Sand',
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <>
      <h2 className="px-1 pt-5 text-label font-semibold text-muted">{title}</h2>
      <section className="divide-y divide-line overflow-hidden rounded-card bg-surface">{children}</section>
    </>
  )
}

export function More() {
  const page = useUI((s) => s.morePage)
  const set = useUI((s) => s.set)
  const settings = useStore((s) => s.settings)
  const current = PAGES.find((p) => p.page === page)
  const open = (p: Exclude<MorePage, null>) => set({ morePage: p })
  const row = (p: Exclude<MorePage, null>, value?: ReactNode) => {
    const def = PAGES.find((x) => x.page === p)!
    return <ListRow key={p} Icon={def.Icon} title={t(def.title)} subtitle={def.subtitle ? t(def.subtitle) : undefined} value={value} onClick={() => open(p)} />
  }
  const langLabel = settings.language ? (LANGS.find((l) => l.id === settings.language)?.label ?? '') : t('Automatic')

  return (
    <div className="min-h-dvh pb-dock-12">
      <header className="pt-safe material sticky top-0 z-20">
        <div className="mx-auto flex max-w-xl items-center px-2 pb-2 pt-3">
          {current ? (
            <>
              <button className="hit-44 grid h-11 w-11 place-items-center rounded-full" onClick={() => set({ morePage: null })} aria-label={t('Back')}>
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
            <Group title={t('App')}>
              {row('appearance', t(THEME_NAME[settings.theme ?? 'system']))}
              <LanguageRow value={langLabel} />
              {row('overview')}
              {row('units', `${settings.energyUnit ?? 'kcal'} · ${settings.unitSystem === 'imperial' ? 'lb' : 'kg'}`)}
              <KeyboardRow />
              {row('logging')}
              <WaterSettingsRow />
            </Group>
            <Group title={t('Your Data')}>
              <ListRow
                Icon={IconBurger}
                title={t('Nutrition Data')}
                subtitle={t('Review days, mark (in)complete')}
                onClick={() => useUI.getState().openDetail('nutrition')}
              />
              <ListRow
                Icon={IconScale}
                title={t('Scale Weight')}
                subtitle={t('Add, correct, delete weigh-ins')}
                onClick={() => useUI.getState().openDetail('weights')}
              />
              {row('checkin', settings.checkInWeekday != null ? weekdays('dayName')[settings.checkInWeekday] : undefined)}
              {row('foods')}
              {row('import')}
              {row('backup')}
            </Group>
            <Group title={t('Connections')}>
              {row('health')}
              {row('reminders')}
              {row('sync')}
              {row('ai', settings.ai?.enabled ? t('On') : t('Off'))}
            </Group>
            <Group title={t('Advanced')}>
              {row('algorithm')}
              {row('device')}
            </Group>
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
      : formatDate(todayISO(new Date(lastAt)), 'short')
    : null
  return (
    <button
      onClick={() => useUI.getState().set({ morePage: 'health' })}
      className="flex w-full items-center gap-3 rounded-card bg-surface px-4 py-3 text-left active:bg-surface-2"
    >
      <span aria-hidden className={`h-2.5 w-2.5 shrink-0 rounded-full ${ok ? 'bg-text' : 'border-2 border-muted'}`} />
      <span className="min-w-0 flex-1">
        <span className="block text-body">{t('Health Connect')}</span>
        <span className="block truncate text-label text-muted">
          {ok ? (when ? t('Connected · {time}', { time: when }) : t('Connected')) : t('Health Connect: check permissions')}
        </span>
      </span>
      <IconChevron width={20} height={20} className="text-muted" />
    </button>
  )
}

/** Check-in weekday (synced): the Plan's check-in is due on it, at least 4 days after the last one. */
function CheckInDayPage() {
  const day = useStore((s) => s.settings.checkInWeekday)
  return (
    <section className="rounded-card bg-surface p-4">
      <h2 className="text-body font-semibold">{t('Check-in day')}</h2>
      <p className="mb-3 text-label text-muted">{t('Your targets are updated once a week on this day.')}</p>
      <CheckInDayChips value={day ?? -1} onChange={(d) => useStore.getState().updateSettings({ checkInWeekday: d })} />
    </section>
  )
}

function LanguageRow({ value }: { value: string }) {
  return <ListRow Icon={IconGlobe} title={t('Language')} subtitle={value} control={<LanguageSelect />} />
}

/** Appearance ([M-02]): automatic choices, then four preview tiles in their own colours; a tap applies at once. */
function AppearancePage() {
  const current = useStore((s) => s.settings.theme) ?? 'system'
  const pick = (theme: ThemeChoice) => useStore.getState().updateSettings({ theme })
  const tiles: { id: ThemeChoice; name: TKey }[] = [
    { id: 'dark', name: 'Dark' },
    { id: 'light', name: 'Light' },
    { id: 'navy', name: 'Navy' },
    { id: 'sand', name: 'Sand' },
  ]
  return (
    <div className="space-y-3 pt-2" role="radiogroup" aria-label={t('Appearance')}>
      <div className="grid gap-2">
        <OptionTile selected={current === 'system'} onClick={() => pick('system')} title={t('Automatic')} hint={t('Follows the system: dark or light')} />
        <OptionTile selected={current === 'brand'} onClick={() => pick('brand')} title={t('Brand · automatic')} hint={t('Follows the system: navy or sand')} />
      </div>
      <div className="grid grid-cols-2 gap-2">
        {tiles.map(({ id, name }) => (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={current === id}
            onClick={() => pick(id)}
            className={`relative rounded-control p-2 text-left ${current === id ? 'chip-selected' : 'bg-surface-2'}`}
          >
            {/* A mini screen in the theme's own colours (data-theme on the tile itself). */}
            <span data-theme={id} className="block overflow-hidden rounded-[0.6rem] bg-bg p-2" aria-hidden>
              <span className="block h-6 rounded-md bg-surface" />
              <span className="mt-1.5 block h-3 w-2/3 rounded-full bg-surface" />
              <span className="mt-2 ml-auto block h-4 w-10 rounded-full bg-accent" />
            </span>
            <span className="mt-1.5 block px-1 text-body font-medium">{t(name)}</span>
            {current === id && (
              <span className="absolute right-3 top-3 grid h-5 w-5 place-items-center rounded-full bg-surface text-accent" aria-hidden>
                <IconCheck width={16} height={16} />
              </span>
            )}
          </button>
        ))}
      </div>
      <ColorSettings choice={current} />
    </div>
  )
}

const COLOR_NAME: Record<ColorKey, TKey> = { accent: 'Main colour', protein: 'Protein', fat: 'Fat', carbs: 'Carbs' }

/**
 * Own colours for the theme in use: the main (action) colour and the three macro colours, each with the system
 * colour picker. Stored per theme, since a colour that reads well on dark rarely does on light. Text on the colour
 * and the selection tint follow by themselves (lib/theme). Low contrast gets a hint, never a block.
 */
function ColorSettings({ choice }: { choice: ThemeChoice }) {
  const systemDark = typeof window === 'undefined' || (window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? true)
  const theme = resolveTheme(choice, systemDark)
  const colors = useStore((s) => s.settings.colors)
  const own = colors?.[theme] ?? {}
  const defaults = THEME_COLORS[theme]
  const save = (next: Partial<Record<ColorKey, string>>) => {
    const rest = { ...colors }
    if (Object.keys(next).length) rest[theme] = next
    else delete rest[theme]
    useStore.getState().updateSettings({ colors: Object.keys(rest).length ? rest : undefined })
  }
  const set = (key: ColorKey, value: string | undefined) => {
    const next = { ...own }
    if (value && value.toLowerCase() !== defaults[key]) next[key] = value.toLowerCase()
    else delete next[key]
    save(next)
  }
  const low = COLOR_KEYS.filter((k) => own[k] && contrastRatio(own[k]!, defaults.bg) < 3)
  return (
    <>
      <h2 className="px-1 pt-4 text-label font-semibold text-muted">{t('Colours · {theme}', { theme: t(THEME_NAME[theme]) })}</h2>
      <section className="divide-y divide-line overflow-hidden rounded-card bg-surface">
        {COLOR_KEYS.map((key) => {
          const name = t(COLOR_NAME[key])
          const changed = own[key] != null
          return (
            <ListRow
              key={key}
              title={name}
              subtitle={changed ? t('Own colour') : t('Theme colour')}
              control={
                <span className="flex items-center gap-1">
                  {changed && (
                    <button type="button" className="btn-text" onClick={() => set(key, undefined)} aria-label={t('Reset {name}', { name })}>
                      {t('Reset')}
                    </button>
                  )}
                  {/* The system colour picker sits invisibly on top of the swatch (the swatch shows the live token). */}
                  <span className="relative grid h-11 w-11 place-items-center">
                    <span className="h-8 w-8 rounded-full outline outline-1 outline-border" style={{ background: `var(--color-${key})` }} aria-hidden />
                    <input
                      type="color"
                      value={own[key] ?? defaults[key]}
                      onChange={(e) => set(key, e.target.value)}
                      aria-label={t('Choose {name}', { name })}
                      className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                    />
                  </span>
                </span>
              }
            />
          )
        })}
      </section>
      {low.length > 0 && (
        <Notice>
          {t('{names}: little contrast with the background, text in this colour may be hard to read.', { names: low.map((k) => t(COLOR_NAME[k])).join(', ') })}
        </Notice>
      )}
      {Object.keys(own).length > 0 && (
        <button type="button" className="btn-text -ml-3" onClick={() => save({})}>
          {t('Reset all colours')}
        </button>
      )}
    </>
  )
}

/** Logging shortcuts (device-local, all off until switched on): macros pinned in the journal, scans straight onto the plate, online search by itself. */
function LoggingPage() {
  const scanToPlate = useStore((s) => !!s.settings.scanToPlate)
  const autoOnline = useStore((s) => !!s.settings.autoOnlineSearch)
  const pinMacros = useStore((s) => !!s.settings.pinMacros)
  const { updateSettings } = useStore.getState()
  return (
    <section className="divide-y divide-line overflow-hidden rounded-card bg-surface">
      <ListRow
        Icon={IconPin}
        title={t('Pin macros in the journal')}
        subtitle={t('Protein, fat and carbs stay at the top with the calories while you scroll')}
        control={<Switch checked={pinMacros} label={t('Pin macros in the journal')} onChange={(on) => updateSettings({ pinMacros: on || undefined })} />}
      />
      <ListRow
        Icon={IconBarcode}
        title={t('Put scans straight on the plate')}
        subtitle={t('For scanning several products in a row')}
        control={
          <Switch checked={scanToPlate} label={t('Put scans straight on the plate')} onChange={(on) => updateSettings({ scanToPlate: on || undefined })} />
        }
      />
      <ListRow
        Icon={IconSearch}
        title={t('Search online automatically')}
        subtitle={t('When your catalog finds nothing. Sends your search text to Open Food Facts.')}
        control={
          <Switch checked={autoOnline} label={t('Search online automatically')} onChange={(on) => updateSettings({ autoOnlineSearch: on || undefined })} />
        }
      />
    </section>
  )
}

/** Units ([M-01]): energy and body measures in one place (all data stays metric and in kcal). */
function UnitsPage() {
  const energy = useStore((s) => s.settings.energyUnit) ?? 'kcal'
  const system = useStore((s) => s.settings.unitSystem) ?? 'metric'
  const { updateSettings } = useStore.getState()
  return (
    <section className="space-y-5 rounded-card bg-surface p-4">
      <div className="space-y-2">
        <h2 className="text-body font-semibold">{t('Energy unit')}</h2>
        <Segmented
          label={t('Energy unit')}
          stretch
          value={energy}
          onChange={(v) => updateSettings({ energyUnit: v === 'kJ' ? 'kJ' : undefined })}
          options={[
            ['kcal', 'kcal'],
            ['kJ', 'kJ'],
          ]}
        />
      </div>
      <div className="space-y-2">
        <h2 className="text-body font-semibold">{t('Units')}</h2>
        <Segmented
          label={t('Units')}
          stretch
          value={system}
          onChange={(v) => updateSettings({ unitSystem: v === 'imperial' ? 'imperial' : undefined })}
          options={[
            ['metric', t('Metric (kg, cm)')],
            ['imperial', t('Imperial (lb, ft)')],
          ]}
        />
      </div>
    </section>
  )
}

/** Optional water tracking: on/off and daily goal (synced setting); the goal says when it was saved. */
function WaterSettingsRow() {
  const enabled = useStore((s) => !!s.settings.waterEnabled)
  const goal = useStore((s) => s.settings.waterGoalMl) ?? DEFAULT_WATER_GOAL_ML
  const { updateSettings } = useStore.getState()
  const note = useFieldNote()
  return (
    <div>
      <ListRow
        Icon={IconDrop}
        title={t('Water tracking')}
        control={<Switch checked={enabled} label={t('Water tracking')} onChange={(on) => updateSettings({ waterEnabled: on })} />}
      />
      {enabled && (
        <label className="flex items-center gap-3 px-4 pb-3 pl-[4.5rem]">
          <span className="flex-1 text-label text-muted">
            {t('Daily water goal (ml)')}
            {note.view}
          </span>
          <DraftNumInput
            className="field !w-24 text-right tabular-nums"
            integer
            aria-label={t('Daily water goal (ml)')}
            unit="ml"
            initial={String(goal)}
            onCommit={(raw) => {
              const v = Number(raw.replace(/\D/g, ''))
              if (v >= 250 && v <= 10000) {
                if (v !== goal) {
                  updateSettings({ waterGoalMl: v })
                  note.saved()
                }
              } else note.invalid(t('Between {min} and {max}', { min: fmt0(250), max: `${fmt0(10000)} ml` }))
            }}
          />
        </label>
      )}
    </div>
  )
}

/** Amount entry: in-app numpad (touch devices) or the system keyboard (device-local setting). */
function KeyboardRow() {
  const choice = useStore((s) => s.settings.keyboard) ?? 'app'
  return (
    <div className="space-y-2 px-4 py-3">
      <div className="flex items-center gap-4">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-surface-2">
          <IconKeypad width={20} height={20} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-body">{t('Number entry')}</span>
          <span className="block text-label text-muted">{t('The app’s own number pad, or your phone’s keyboard')}</span>
        </span>
      </div>
      <Segmented
        label={t('Number entry')}
        stretch
        size="sm"
        value={choice}
        onChange={(v) => useStore.getState().updateSettings({ keyboard: v === 'system' ? 'system' : undefined })}
        options={[
          ['app', t('App numpad')],
          ['system', t('System keyboard')],
        ]}
      />
    </div>
  )
}
