import { lazy, Suspense, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react'
import { BlockedScreen } from './components/BlockedScreen'
import { FoodDrawer, preloadDrawer } from './components/FoodDrawer'
import { NumpadHost } from './components/Numpad'
import { DaySheet, EntrySheet, HourSheet, QuickActionsSheet, WeightSheet } from './components/Sheets'
import { TargetSheet } from './components/TargetSheet'
import { TabBar } from './components/TabBar'
import { detectLang, isLangLoaded, loadLang, setLang, t } from './i18n'
import { DetailStack } from './components/DetailStack'
import type { Detail, SheetKind } from './store/useUI'
import { setSystemBarsTheme } from './platform'
import { useStore } from './store/useStore'
import { CUSTOM_COLOR_PROPS, customColorVars, isLightTheme, resolveTheme, THEME_BG } from './lib/theme'
import { useUI } from './store/useUI'
import { FoodLog } from './views/FoodLog'
import { setEnergyUnit, setUnitSystem } from './lib/format'

// Screens opened less often load on demand (keeps the startup bundle small, see scripts/check-bundle.mjs) and are
// preloaded once the app is idle, so opening one does not wait for the network or disk.
const loadDetails = () => import('./views/Details')
const metricPages = {
  nutrient: () => import('./views/metrics/NutrientDetail'),
  macros: () => import('./views/metrics/MacrosDetail'),
  steps: () => import('./views/metrics/StepsDetail'),
  scale: () => import('./views/metrics/ScaleDetail'),
  goal: () => import('./views/metrics/GoalDetail'),
  habit: () => import('./views/metrics/HabitDetail'),
}
const loadMetrics = () => Promise.all(Object.values(metricPages).map((load) => load()))
const sheets = {
  goal: () => import('./views/strategy/GoalSheet'),
  program: () => import('./views/strategy/ProgramSheet'),
  checkin: () => import('./views/strategy/CheckInSheet'),
  dietbreak: () => import('./views/strategy/DietBreakSheet'),
  opengym: () => import('./components/drawer/OpenGymImportSheet'),
}
const loadSheets = () => Promise.all(Object.values(sheets).map((load) => load()))
const GoalSheet = lazy(() => sheets.goal().then((m) => ({ default: m.GoalSheet })))
const ProgramSheet = lazy(() => sheets.program().then((m) => ({ default: m.ProgramSheet })))
const CheckInSheet = lazy(() => sheets.checkin().then((m) => ({ default: m.CheckInSheet })))
const DietBreakSheet = lazy(() => sheets.dietbreak().then((m) => ({ default: m.DietBreakSheet })))
const OpenGymImportSheet = lazy(() => sheets.opengym().then((m) => ({ default: m.OpenGymImportSheet })))
const loadBody = () => import('./views/Body')
const loadNutrients = () => import('./views/Nutrients')
const loadMore = () => import('./views/More')
// Data managers and their sheets (More → Your data, weigh-in list): not needed for the first screen.
const loadData = () => import('./views/DataManager')
const WeighInsManager = lazy(() => loadData().then((m) => ({ default: m.WeighInsManager })))
const NutritionManager = lazy(() => loadData().then((m) => ({ default: m.NutritionManager })))
const WeighInSheet = lazy(() => loadData().then((m) => ({ default: m.WeighInSheet })))
const NutritionDaySheet = lazy(() => loadData().then((m) => ({ default: m.NutritionDaySheet })))
const ConsentSheet = lazy(() => import('./components/ai/ConsentSheet').then((m) => ({ default: m.ConsentSheet })))
const WhatFitsSheet = lazy(() => import('./components/ai/WhatFitsSheet').then((m) => ({ default: m.WhatFitsSheet })))
const LabelPhotoSheet = lazy(() => import('./components/ai/LabelPhotoSheet').then((m) => ({ default: m.LabelPhotoSheet })))
// The overview is not the first screen (the app opens on the journal); it loads on idle like the other pages.
const loadDashboard = () => import('./views/Dashboard')
const loadStrategy = () => import('./views/Strategy')
const Strategy = lazy(() => loadStrategy().then((m) => ({ default: m.Strategy })))
const ExpenditureDetail = lazy(() => loadDetails().then((m) => ({ default: m.ExpenditureDetail })))
const WeightDetail = lazy(() => loadDetails().then((m) => ({ default: m.WeightDetail })))
const NutrientDetail = lazy(() => metricPages.nutrient().then((m) => ({ default: m.NutrientDetail })))
const MacrosDetail = lazy(() => metricPages.macros().then((m) => ({ default: m.MacrosDetail })))
const StepsDetail = lazy(() => metricPages.steps().then((m) => ({ default: m.StepsDetail })))
const ScaleDetail = lazy(() => metricPages.scale().then((m) => ({ default: m.ScaleDetail })))
const GoalDetail = lazy(() => metricPages.goal().then((m) => ({ default: m.GoalDetail })))
const WeighInHabit = lazy(() => metricPages.habit().then((m) => ({ default: m.WeighInHabit })))
const LoggingHabit = lazy(() => metricPages.habit().then((m) => ({ default: m.LoggingHabit })))
const BodyPage = lazy(() => loadBody().then((m) => ({ default: m.BodyPage })))
const NutrientsPage = lazy(() => loadNutrients().then((m) => ({ default: m.NutrientsPage })))
const More = lazy(() => loadMore().then((m) => ({ default: m.More })))
const Dashboard = lazy(() => loadDashboard().then((m) => ({ default: m.Dashboard })))
const Onboarding = lazy(() => import('./views/Onboarding').then((m) => ({ default: m.Onboarding })))

function preloadScreens() {
  const run = () =>
    void Promise.all([
      loadDashboard(),
      loadStrategy(),
      loadDetails(),
      loadMetrics(),
      loadBody(),
      loadNutrients(),
      loadMore(),
      loadSheets(),
      loadData(),
      preloadDrawer(),
    ]).catch(() => {})
  if ('requestIdleCallback' in window) window.requestIdleCallback(run, { timeout: 3000 })
  else setTimeout(run, 1500)
}

/**
 * Mounts a lazily loaded sheet the first time it is opened and keeps it mounted afterwards (closing
 * animation, faster reopening). Its code is preloaded when the app is idle, so the first open rarely waits.
 */
function OnDemand({ kind, children }: { kind: Exclude<SheetKind, null>; children: ReactNode }) {
  const open = useUI((s) => s.sheet === kind)
  const [used, setUsed] = useState(open)
  if (open && !used) setUsed(true)
  return used ? <Suspense fallback={null}>{children}</Suspense> : null
}

/** Like `OnDemand`, for sheets opened through their own UI state instead of `sheet`. */
function OnDemandWhen({ open, children }: { open: boolean; children: ReactNode }) {
  const [used, setUsed] = useState(open)
  if (open && !used) setUsed(true)
  return used ? <Suspense fallback={null}>{children}</Suspense> : null
}

/** Shown only if loading takes noticeably long (a quick load never flashes a "Loading" screen). */
function Loading() {
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    const id = setTimeout(() => setVisible(true), 400)
    return () => clearTimeout(id)
  }, [])
  return <div className="grid min-h-dvh place-items-center text-muted">{visible ? (isLangLoaded(detectLang()) ? t('Loading…') : '…') : null}</div>
}

/**
 * Short status message at the bottom, above the dock (above a sheet's footer while one is open).
 * With an action (e.g. "Undo") it stays longer, and it waits while that button has the focus.
 */
function Toast() {
  const toast = useUI((s) => s.toast)
  const set = useUI((s) => s.set)
  const overSheet = useUI((s) => s.sheet != null || s.drawerHour != null || s.editEntryId != null)
  const [focused, setFocused] = useState(false)
  useEffect(() => {
    if (!toast || focused) return
    const t = setTimeout(() => set({ toast: null }), toast.action ? 5000 : 2600)
    return () => clearTimeout(t)
  }, [toast, set, focused])
  useEffect(() => {
    if (!toast) setFocused(false)
  }, [toast])
  if (!toast) return null
  return (
    <div
      className={`pointer-events-none fixed inset-x-0 z-50 px-4 pb-2 ${overSheet ? 'bottom-[calc(env(safe-area-inset-bottom)+6rem)]' : 'bottom-dock'}`}
      role="status"
    >
      <div key={toast.id} className="toast-in mx-auto flex max-w-xl items-center gap-3 rounded-control bg-text px-4 py-2.5 text-body font-medium text-bg">
        <span className="min-w-0 flex-1">{toast.text}</span>
        {toast.action && (
          <button
            className="pointer-events-auto -my-1 min-h-11 shrink-0 px-2 font-semibold underline underline-offset-4"
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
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

/** Applies the colour theme: data-theme for an explicit choice, own colours, the browser bar colour and the Android system bars. */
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
  // Own colours (More → Appearance) for the active theme, on top of the stylesheet; removed again when reset.
  const colors = useStore((s) => s.settings.colors)
  useEffect(() => {
    const style = document.documentElement.style
    for (const prop of CUSTOM_COLOR_PROPS) style.removeProperty(prop)
    for (const [prop, value] of Object.entries(customColorVars(colors, theme))) style.setProperty(prop, value)
  }, [colors, theme])
}

export function App() {
  const hydrated = useUI((s) => s.hydrated)
  const view = useUI((s) => s.view)
  const detail = useUI((s) => s.detail)
  const editWeighIn = useUI((s) => s.editWeighIn)
  const editNutritionDay = useUI((s) => s.editNutritionDay)
  const aiConsent = useUI((s) => s.aiConsent)
  const labelPhoto = useUI((s) => s.labelPhoto)
  const initialized = useStore((s) => s.initialized)
  const storageBlocked = useStore((s) => s.storageBlocked)
  useTheme()
  // Language: set before rendering; the key below re-mounts the tree so every text switches at once.
  const chosen = useStore((s) => s.settings.language)
  const lang = chosen ?? detectLang()
  const [, langLoaded] = useState(0)
  const langReady = isLangLoaded(lang)
  useEffect(() => {
    if (!langReady) void loadLang(lang).then(() => langLoaded((n) => n + 1))
  }, [lang, langReady])
  if (langReady) setLang(lang)
  const unit = useStore((s) => s.settings.energyUnit) ?? 'kcal'
  setEnergyUnit(unit)
  const units = useStore((s) => s.settings.unitSystem) ?? 'metric'
  setUnitSystem(units)

  // New tab → start at the top (detail pages scroll in their own layer).
  // Block body: newer Chromium returns a Promise from scrollTo, which React would treat as a broken cleanup.
  // Also when the app appears after the onboarding ([ON-04]): the food log starts at the top.
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs on tab changes on purpose; the deps are triggers, not inputs
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [view, initialized])
  useEffect(() => {
    if (hydrated && initialized) preloadScreens()
  }, [hydrated, initialized])

  if (!hydrated || !langReady) return <Loading />
  // Stored data that cannot be used: before onboarding, so nothing (import, restore, sync settings) can replace it.
  if (storageBlocked) return <BlockedScreen reason={storageBlocked} />
  if (!initialized)
    return (
      <Suspense key={`${lang}-${unit}-${units}`} fallback={<Loading />}>
        <Onboarding />
      </Suspense>
    )

  return (
    <div className="min-h-dvh" key={`${lang}-${unit}-${units}`} lang={lang}>
      <DetailStack
        detail={detail}
        renderDetail={(d) => <Suspense fallback={<Loading />}>{detailPage(d)}</Suspense>}
        main={
          <Suspense fallback={<Loading />}>
            {view === 'foodlog' && <FoodLog />}
            {view === 'dashboard' && <Dashboard />}
            {view === 'strategy' && <Strategy />}
            {view === 'more' && <More />}
          </Suspense>
        }
      />
      <TabBar />
      <FoodDrawer />
      <QuickActionsSheet />
      <WeightSheet />
      <DaySheet />
      <HourSheet />
      <EntrySheet />
      <TargetSheet />
      <OnDemand kind="goal">
        <GoalSheet />
      </OnDemand>
      <OnDemand kind="program">
        <ProgramSheet />
      </OnDemand>
      <OnDemand kind="checkin">
        <CheckInSheet />
      </OnDemand>
      <OnDemand kind="dietbreak">
        <DietBreakSheet />
      </OnDemand>
      <OnDemand kind="whatfits">
        <WhatFitsSheet />
      </OnDemand>
      <OnDemand kind="opengym">
        <OpenGymImportSheet />
      </OnDemand>
      <OnDemandWhen open={editWeighIn != null}>
        <WeighInSheet />
      </OnDemandWhen>
      <OnDemandWhen open={editNutritionDay != null}>
        <NutritionDaySheet />
      </OnDemandWhen>
      <OnDemandWhen open={labelPhoto != null}>
        <LabelPhotoSheet />
      </OnDemandWhen>
      <OnDemandWhen open={aiConsent != null}>
        <ConsentSheet />
      </OnDemandWhen>
      <NumpadHost />
      <Toast />
    </div>
  )
}

function detailPage(d: Exclude<Detail, null>) {
  switch (d) {
    case 'expenditure':
      return <ExpenditureDetail />
    case 'weight':
      return <WeightDetail />
    case 'weights':
      return <WeighInsManager />
    case 'nutrition':
      return <NutritionManager />
    case 'nutrients':
      return <NutrientsPage />
    case 'body':
      return <BodyPage />
    case 'nutrient':
      return <NutrientDetail />
    case 'macros':
      return <MacrosDetail />
    case 'steps':
      return <StepsDetail />
    case 'scale':
      return <ScaleDetail />
    case 'goal':
      return <GoalDetail />
    case 'weighins':
      return <WeighInHabit />
    case 'logging':
      return <LoggingHabit />
  }
}
