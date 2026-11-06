import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { App } from './App'
import { ErrorBoundary } from './components/ErrorBoundary'
import { isNative, installNativeBackButton } from './platform'
import { countLayers, installBackButton } from './store/backButton'
import { bootApp } from './store/boot'
import { installErrorLog } from './store/errorLog'
import { installHealthSync } from './store/health'
import { installReminders } from './store/reminders'
import { useStore, whenHydrated } from './store/useStore'
import { useUI } from './store/useUI'

installErrorLog() // first, so errors during boot are captured too
void bootApp()
installBackButton(useUI)
// Android app: the hardware back button walks the same layers; with nothing open the app goes to the background.
void installNativeBackButton(() => countLayers(useUI.getState()) > 0)
if (isNative()) document.documentElement.classList.add('native')
// Health Connect import at start and on every return to the app (no-op in the browser / when off).
void whenHydrated(useStore).then(() => { installHealthSync(); installReminders() })

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
)
