import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { App } from './App'
import { ErrorBoundary } from './components/ErrorBoundary'
import { installBackButton } from './store/backButton'
import { bootApp } from './store/boot'
import { installErrorLog } from './store/errorLog'
import { useUI } from './store/useUI'

installErrorLog() // first, so errors during boot are captured too
void bootApp()
installBackButton(useUI)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
)
