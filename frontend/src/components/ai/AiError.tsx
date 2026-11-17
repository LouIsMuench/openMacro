import { aiErrorText } from '../../lib/ai/errors'
import type { AiError as AiErrorCode } from '../../lib/ai/provider'
import { t, type TKey } from '../../i18n'
import { Notice } from '../ui/Notice'

type Action = { label: string; onClick(): void }

/**
 * An AI request did not work: plain text in the card where it ran, "Try again" and the way by hand (6.3) — or own
 * `actions` instead of both (e.g. "Change model" for a model that cannot listen). `text` instead of `error`: an
 * outcome of the flow itself (already translated).
 */
export function AiError(
  props: ({ error: AiErrorCode } | { text: string }) & ({ onRetry(): void; manualLabel: string; onManual(): void } | { actions: Action[] }),
) {
  const code = 'error' in props ? aiErrorText(props.error) : null
  const text = 'text' in props ? props.text : code && t(code as TKey)
  if (!text) return null
  const actions =
    'actions' in props
      ? props.actions
      : [
          { label: t('Try again'), onClick: props.onRetry },
          { label: props.manualLabel, onClick: props.onManual },
        ]
  return (
    <Notice>
      <p role="alert">{text}</p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        {actions.map((a) => (
          <button key={a.label} type="button" className="btn on-bg" onClick={a.onClick}>
            {a.label}
          </button>
        ))}
      </div>
    </Notice>
  )
}
