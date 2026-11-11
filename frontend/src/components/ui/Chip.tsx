import type { ReactNode } from 'react'

/**
 * Pill for filters ("which list?") and values ("set the field to 100 g") (4.4, [D-05]). Chips never trigger other
 * actions; those are buttons.
 */
export function Chip({
  selected = false,
  onClick,
  children,
  kind = 'filter',
  radio = false,
  className = '',
}: {
  selected?: boolean
  onClick(): void
  children: ReactNode
  kind?: 'filter' | 'value'
  /** One choice in a `radiogroup` (single choice): role radio + aria-checked instead of aria-pressed. */
  radio?: boolean
  className?: string
}) {
  return (
    <button
      type="button"
      {...(radio ? { role: 'radio', 'aria-checked': selected } : { 'aria-pressed': selected })}
      data-kind={kind}
      onClick={onClick}
      className={`hit-44 inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-body tabular-nums transition-colors duration-[var(--motion-fast)] ${selected ? 'chip-selected' : 'bg-surface-2'} ${className}`}
    >
      {children}
    </button>
  )
}
