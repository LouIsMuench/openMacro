import type { ReactNode } from 'react'
import { Sheet } from './Sheet'
import { Notice } from './ui/Notice'
import { t } from '../i18n'

/**
 * Asks once, in the app's own style (never the browser's own dialog): a short text and two named buttons.
 * `safe: 'cancel'` makes the way back the main button (e.g. "Keep editing" before "Discard").
 */
export function ConfirmSheet({
  open,
  title,
  text,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onCancel,
  safe = 'confirm',
}: {
  open: boolean
  title: string
  text?: ReactNode
  confirmLabel: string
  cancelLabel: string
  onConfirm(): void
  onCancel(): void
  safe?: 'confirm' | 'cancel'
}) {
  return (
    <Sheet open={open} onClose={onCancel} title={title} size="auto">
      <div className="space-y-4 px-4 pb-4 pt-1">
        {text != null && <Notice>{text}</Notice>}
        <div className="grid grid-cols-[2fr_3fr] gap-2">
          {safe === 'cancel' ? (
            <>
              <button type="button" className="btn" onClick={onConfirm}>
                {confirmLabel}
              </button>
              <button type="button" className="btn btn-primary" onClick={onCancel}>
                {cancelLabel}
              </button>
            </>
          ) : (
            <>
              <button type="button" className="btn" onClick={onCancel}>
                {cancelLabel}
              </button>
              <button type="button" className="btn btn-primary" onClick={onConfirm}>
                {confirmLabel}
              </button>
            </>
          )}
        </div>
      </div>
    </Sheet>
  )
}

/**
 * "Discard changes?" before leaving an edited form: "Keep editing" is the main button. `onClose` runs on both
 * answers; "Discard" then also runs `onDiscard`. `draft` asks "Discard draft?" instead (new, unsaved item).
 */
export function DiscardSheet({ open, onClose, onDiscard, draft = false }: { open: boolean; onClose(): void; onDiscard(): void; draft?: boolean }) {
  return (
    <ConfirmSheet
      open={open}
      title={draft ? t('Discard draft?') : t('Discard changes?')}
      confirmLabel={t('Discard')}
      cancelLabel={t('Keep editing')}
      safe="cancel"
      onCancel={onClose}
      onConfirm={() => {
        onClose()
        onDiscard()
      }}
    />
  )
}
