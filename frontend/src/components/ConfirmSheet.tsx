import type { ReactNode } from 'react'
import { Sheet } from './Sheet'
import { Notice } from './ui/Notice'

/**
 * Asks once, in the app's own style (instead of the browser's confirm()): a short text and two named buttons.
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
