import { Component, type ErrorInfo, type ReactNode } from 'react'
import { recordError } from '../store/errorLog'
import { t } from '../i18n'

/**
 * Last line of defence against a white screen: a rendering error shows a recovery screen instead,
 * and is written to the local error log. The user's data is untouched (it lives in IndexedDB).
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null }

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    const stack = [error.stack, info.componentStack].filter(Boolean).join('\n')
    recordError('render', Object.assign(new Error(error.message), { name: error.name, stack }))
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <main className="pt-safe mx-auto grid min-h-dvh max-w-xl place-items-center px-6 text-center">
        <div className="space-y-4">
          <h1 className="text-title font-semibold">{t('Something went wrong')}</h1>
          <p className="text-label text-muted">
            {t(
              'Your data is safe on this device. Reload the app; if this keeps happening, copy the error log under More → Device & Data and attach it to a bug report.',
            )}
          </p>
          <p className="break-words rounded-control bg-surface p-3 text-left font-mono text-label text-muted">{this.state.error.message}</p>
          <button className="btn btn-primary w-full" onClick={() => location.reload()}>
            {t('Reload')}
          </button>
        </div>
      </main>
    )
  }
}
