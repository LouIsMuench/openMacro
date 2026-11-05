import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { App } from './App'
import { installBackButton } from './store/backButton'
import { bootApp } from './store/boot'
import { useUI } from './store/useUI'

void bootApp()
installBackButton(useUI)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
