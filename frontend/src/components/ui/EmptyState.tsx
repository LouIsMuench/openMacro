import type { ReactNode } from 'react'

/** Empty state (4.4 "Leere Zustände"): what is missing, what it brings, exactly one button. No picture, no emoji. */
export function EmptyState({
  title,
  text,
  action,
  primary = false,
}: {
  title: ReactNode
  text?: ReactNode
  action?: { label: string; onClick(): void }
  primary?: boolean
}) {
  return (
    <div className="space-y-3 py-2">
      <div>
        <p className="text-body font-medium">{title}</p>
        {text != null && <p className="text-label text-muted">{text}</p>}
      </div>
      {action && (
        <button type="button" className={`btn ${primary ? 'btn-primary' : ''}`} onClick={action.onClick}>
          {action.label}
        </button>
      )}
    </div>
  )
}
