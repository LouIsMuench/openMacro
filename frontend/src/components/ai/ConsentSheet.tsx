import { t } from '../../i18n'
import { useStore } from '../../store/useStore'
import { useUI } from '../../store/useUI'
import { Sheet } from '../Sheet'

/** Runs `action` once the user has agreed to "What leaves this device" (asks the first time only). */
export function withAiConsent(action: () => void) {
  if (useStore.getState().settings.ai?.consentAt) return action()
  useUI.getState().set({ aiConsent: { next: action } })
}

/**
 * "What leaves this device" (6.2 "Einwilligung"): shown once before the first AI request, and to read again from
 * More → AI assistant. "Agree and continue" stores the time and runs the waiting action.
 */
export function ConsentSheet() {
  const pending = useUI((s) => s.aiConsent)
  const close = () => useUI.getState().set({ aiConsent: null })
  const agree = () => {
    const { settings, updateSettings } = useStore.getState()
    updateSettings({ ai: { enabled: true, ...settings.ai, consentAt: Date.now() } })
    const next = pending?.next
    close()
    next?.()
  }
  return (
    <Sheet
      open={!!pending}
      onClose={close}
      title={t('What leaves this device')}
      size="auto"
      footer={
        <div className="grid grid-cols-[2fr_3fr] gap-2 px-4 py-3">
          <button type="button" className="btn" onClick={close}>
            {t('Not now')}
          </button>
          <button type="button" className="btn btn-primary" onClick={agree}>
            {t('Agree and continue')}
          </button>
        </div>
      }
    >
      <div className="space-y-3 px-4 pb-4 pt-1 text-body">
        <p>
          {t(
            'Only what the request needs goes to the AI provider you set up: the text you type, the recording you speak, the photo you take, or a short list of your foods with their nutrition per 100 g and today’s remaining targets. Your history, weight and goals stay here.',
          )}
        </p>
        <p>{t('Photos are sent once and not stored in the app.')}</p>
        <p>{t('If you use the model for speech, your voice recording is sent to it as audio and not stored in the app.')}</p>
        <p>{t('Without a model for speech, your browser or phone turns speech into text and may use its maker’s online service.')}</p>
        <p>{t('Food names that are not in your own catalog are looked up on Open Food Facts.')}</p>
        <p>{t('The provider bills your key for each request.')}</p>
      </div>
    </Sheet>
  )
}
