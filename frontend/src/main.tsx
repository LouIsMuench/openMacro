import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// DM Sans, self-hosted (works offline), with its optical-size axis.
import '@fontsource-variable/dm-sans/opsz.css'
import './index.css'
import { App } from './App'
import { ErrorBoundary } from './components/ErrorBoundary'
import { installNativeBackButton, installUrlHandler, isNative } from './platform'
import { parseShortcutUrl } from './lib/shortcuts'
import { todayISO } from './lib/dates'
import { installBackButton } from './store/backButton'
import { bootApp } from './store/boot'
import { installErrorLog } from './store/errorLog'
import { useStore, whenHydrated } from './store/useStore'
import { useUI } from './store/useUI'

installErrorLog() // first, so errors during boot are captured too
void bootApp()
const backButton = installBackButton(useUI)
// Android app: the hardware back button walks the same layers; with nothing open the app goes to the background.
void installNativeBackButton(() => backButton.back())
if (isNative()) document.documentElement.classList.add('native')
// Health Connect import at start and on every return to the app (no-op in the browser / when off).
void whenHydrated(useStore).then(() => {
  // Stored data that cannot be used (blocking screen): nothing may read or write it, so none of this starts.
  if (useStore.getState().storageBlocked) return
  // App-only features (Health Connect, reminders, nutrition write, widget) do nothing in the browser:
  // they load only in the app, which keeps the start bundle of the web version small.
  if (isNative()) {
    void import('./store/health').then((m) => m.installHealthSync())
    void import('./store/reminders').then((m) => m.installReminders())
    void import('./store/healthWrite').then((m) => m.installNutritionWrite())
    void import('./store/widget').then((m) => m.installWidget())
  }
  // Long press on the app icon → "Log weight", "Scan barcode", "Search food", "Quick add" (today, food log).
  void installUrlHandler((url) => {
    const action = parseShortcutUrl(url)
    if (!action || !useStore.getState().initialized) return
    const ui = useUI.getState()
    ui.set({ detail: null, prevDetail: null, morePage: null, sheet: null })
    ui.selectDate(todayISO())
    ui.setView('foodlog')
    if (action === 'weight') ui.openWeight()
    else ui.logFood(action)
  })
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
)
