import type { ReactNode } from 'react'
import { t } from '../../i18n'

/** The footer of an AI flow: while a request runs, what is happening and "Cancel"; otherwise the flow's own action. */
export function AiFooter({ busy, status, onCancel, children }: { busy: boolean; status: string; onCancel(): void; children: ReactNode }) {
  if (!busy) return <>{children}</>
  return (
    <div className="flex items-center gap-3">
      <p role="status" className="flex-1 text-body">
        {status}
      </p>
      <button type="button" className="btn" onClick={onCancel}>
        {t('Cancel')}
      </button>
    </div>
  )
}
