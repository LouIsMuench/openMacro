import type { ReactNode } from 'react'
import { IconInfo } from '../icons'

/** Neutral hint (4.4 "Hinweis"): surface, info icon, normal text – never a signal colour. */
export function Notice({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className={`flex gap-2 rounded-control bg-surface-2 p-3 text-body ${className}`}>
      <IconInfo width={20} height={20} className="mt-px shrink-0" />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  )
}
