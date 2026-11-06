import { lazy, Suspense, useEffect, useState, useSyncExternalStore } from 'react'
import { FoodDrawer } from './components/FoodDrawer'
import { Intro } from './components/Intro'
import { DaySheet, EntrySheet, HourSheet, ShortcutsSheet, WeightSheet } from './components/Sheets'
import { TabBar } from './components/TabBar'
import { detectLang, I18N_READY, isLangLoaded, loadLang, setLang } from './i18n'
import { setSystemBarsTheme } from './platform'
import { useStore } from './store/useStore'
import { isLightTheme, resolveTheme, THEME_BG } from './lib/theme'
import { useUI } from './store/useUI'
import { Dashboard } from './views/Dashboard'
import { NutritionDaySheet, NutritionManager, WeighInSheet, WeighInsManager } from './views/DataManager'
import { NutrientsPage } from './views/Nutrients'
import { FoodLog } from './views/FoodLog'
import { CheckInSheet, GoalSheet, ProgramSheet, Strategy } from './views/Strategy'
import { setEnergyUnit } from './lib/format'

// Screens opened less often load on demand (keeps the startup bundle small, see scripts/check-bundle.mjs).
const ExpenditureDetail = lazy(() => import('./views/Details').then((m) => ({ default: m.ExpenditureDetail })))
const WeightDetail = lazy(() => import('./views/Details').then((m) => ({ default: m.WeightDetail })))
const NutrientDetail = lazy(() => import('./views/Metrics').then((m) => ({ default: m.NutrientDetail })))
const MacrosDetail = lazy(() => import('./views/Metrics').then((m) => ({ default: m.MacrosDetail })))
const StepsDetail = lazy(() => import('./views/Metrics').then((m) => ({ default: m.StepsDetail })))
const ScaleDetail = lazy(() => import('./views/Metrics').then((m) => ({ default: m.ScaleDetail })))
const GoalDetail = lazy(() => import('./views/Metrics').then((m) => ({ default: m.GoalDetail })))
const WeighInHabit = lazy(() => import('./views/Metrics').then((m) => ({ default: m.WeighInHabit })))
const LoggingHabit = lazy(() => import('./views/Metrics').then((m) => ({ default: m.LoggingHabit })))
const BodyPage = lazy(() => import('./views/Body').then((m) => ({ default: m.BodyPage })))
const More = lazy(() => import('./views/More').then((m) => ({ default: m.More })))
const Onboarding = lazy(() => import('./views/Onboarding').then((m) => ({ default: m.Onboarding })))

const Loading = () => <div className="grid min-h-dvh place-items-center text-muted">Loading…</div>

/** Short status message; with an action (e.g. "Undo") it stays longer and the button is tappable. */
function Toast() {
  const toast = useUI((s) => s.toast)
  const set = useUI((s) => s.set)
  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => set({ toast: null }), toast.action ? 5000 : 2600)
    return () => clearTimeout(t)
  }, [toast, set])
  if (!toast) return null
  return (
    <div className="pointer-events-none fixed inset-x-0 top-20 z-50 flex justify-center px-4" role="status">
      <div
        key={toast.id}
        className="toast-in flex items-center gap-3 rounded-full bg-surface-3/80 py-2 pl-4 pr-2 text-sm font-medium shadow-[0_10px_30px_rgb(0_0_0/0.5)] backdrop-blur-xl backdrop-saturate-150 material-edge-top"
      >
        <span className="py-0.5 pr-2">{toast.text}</span>
        {toast.action && (
          <button
            className="pressable pointer-events-auto rounded-full bg-text px-3 py-1 text-sm font-semibold text-bg"
            onClick={() => {
              toast.action!.run()
              set({ toast: null })
            }}
          >
            {toast.action.label}
          </button>
        )}
      </div>
    </div>
  )
}

const darkQuery = typeof window === 'undefined' ? null : window.matchMedia('(prefers-color-scheme: dark)')
const subscribeScheme = (fn: () => void) => {
  darkQuery?.addEventListener('change', fn)
  return () => darkQuery?.removeEventListener('change', fn)
}

/** Applies the colour theme: data-theme for an explicit choice, the browser bar colour and the Android system bars. */
function useTheme() {
  const choice = useStore((s) => s.settings.theme) ?? 'system'
  const systemDark = useSyncExternalStore(subscribeScheme, () => darkQuery?.matches ?? true)
  const theme = resolveTheme(choice, systemDark)
  useEffect(() => {
    const root = document.documentElement
    // Without data-theme the stylesheet follows the system between the classic dark and light.
    if (choice === 'system') delete root.dataset.theme
    else root.dataset.theme = theme
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_BG[theme])
    void setSystemBarsTheme(isLightTheme(theme) ? 'light' : 'dark')
  }, [choice, theme])
}

export function App() {
  const hydrated = useUI((s) => s.hydrated)
  const view = useUI((s) => s.view)
  const detail = useUI((s) => s.detail)
  const initialized = useStore((s) => s.initialized)
  useTheme()
  // Language: set before rendering; the key below re-mounts the tree so every text switches at once.
  const chosen = useStore((s) => s.settings.language)
  const lang = I18N_READY ? (chosen ?? detectLang()) : 'en'
  const [, langLoaded] = useState(0)
  const langReady = isLangLoaded(lang)
  useEffect(() => {
    if (!langReady) void loadLang(lang).then(() => langLoaded((n) => n + 1))
  }, [lang, langReady])
  if (langReady) setLang(lang)
  const unit = useStore((s) => s.settings.energyUnit) ?? 'kcal'
  setEnergyUnit(unit)

  // New screen → start at the top.
  // Block body: newer Chromium returns a Promise from scrollTo, which React would treat as a broken cleanup.
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs on screen changes on purpose; the deps are the trigger, not inputs
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [view, detail])

  if (!hydrated || !langReady) return <Loading />
  if (!initialized)
    return (
      <Suspense key={`${lang}-${unit}`} fallback={<Loading />}>
        <Onboarding />
      </Suspense>
    )

  return (
    <div className="min-h-dvh" key={`${lang}-${unit}`} lang={lang}>
      <Suspense fallback={<Loading />}>
        {detail === 'expenditure' ? (
          <ExpenditureDetail />
        ) : detail === 'weight' ? (
          <WeightDetail />
        ) : detail === 'weights' ? (
          <WeighInsManager />
        ) : detail === 'nutrition' ? (
          <NutritionManager />
        ) : detail === 'nutrients' ? (
          <NutrientsPage />
        ) : detail === 'body' ? (
          <BodyPage />
        ) : detail === 'nutrient' ? (
          <NutrientDetail />
        ) : detail === 'macros' ? (
          <MacrosDetail />
        ) : detail === 'steps' ? (
          <StepsDetail />
        ) : detail === 'scale' ? (
          <ScaleDetail />
        ) : detail === 'goal' ? (
          <GoalDetail />
        ) : detail === 'weighins' ? (
          <WeighInHabit />
        ) : detail === 'logging' ? (
          <LoggingHabit />
        ) : (
          <>
            {view === 'foodlog' && <FoodLog />}
            {view === 'dashboard' && <Dashboard />}
            {view === 'strategy' && <Strategy />}
            {view === 'more' && <More />}
          </>
        )}
      </Suspense>
      <TabBar />
      <FoodDrawer />
      <ShortcutsSheet />
      <WeightSheet />
      <DaySheet />
      <HourSheet />
      <EntrySheet />
      <GoalSheet />
      <ProgramSheet />
      <CheckInSheet />
      <WeighInSheet />
      <NutritionDaySheet />
      <Toast />
      <Intro />
    </div>
  )
}
