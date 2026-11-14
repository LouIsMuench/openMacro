import { aiErrorText } from '../../lib/ai/errors'
import type { AiError as AiErrorCode } from '../../lib/ai/provider'
import { t, type TKey } from '../../i18n'
import { Notice } from '../ui/Notice'

/** An AI request did not work: plain text in the card where it ran, "Try again" and the way by hand (6.3). */
export function AiError({
  error,
  onRetry,
  manualLabel,
  onManual,
  actions,
}: {
  error: AiErrorCode
  onRetry(): void
  manualLabel: string
  onManual(): void
  /** Replaces "Try again" + the way by hand (e.g. "Change model" for a model that cannot listen). */
  actions?: { label: string; onClick(): void }[]
}) {
  const text = aiErrorText(error)
  if (!text) return null
  return (
    <Notice>
      <p role="alert">{t(text as TKey)}</p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        {(
          actions ?? [
            { label: t('Try again'), onClick: onRetry },
            { label: manualLabel, onClick: onManual },
          ]
        ).map((a) => (
          <button key={a.label} type="button" className="btn on-bg" onClick={a.onClick}>
            {a.label}
          </button>
        ))}
      </div>
    </Notice>
  )
}
