import type { ReactNode } from 'react'

/** Round 44 px icon-only button (4.4 "Symbol"); always named via `label`. `on="bg"` gives it an edge on the page background. */
export function IconButton({
  label,
  onClick,
  children,
  on = 'surface',
  className = '',
  ...aria
}: {
  label: string
  onClick(): void
  children: ReactNode
  on?: 'surface' | 'bg'
  className?: string
  'aria-haspopup'?: 'menu' | 'dialog'
  'aria-expanded'?: boolean
  'aria-pressed'?: boolean
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className={`pressable grid h-11 w-11 shrink-0 place-items-center rounded-full ${on === 'bg' ? 'on-bg' : 'bg-surface-2'} ${className}`}
      {...aria}
    >
      {children}
    </button>
  )
}
