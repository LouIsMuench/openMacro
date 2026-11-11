import type { ReactNode } from 'react'
import { IconCheck } from '../icons'

/** One choice in a form, with title and short explanation (4.4 "Options-Kachel"). Put several in a `radiogroup`. */
export function OptionTile({
  selected,
  onClick,
  title,
  hint,
  className = '',
}: {
  selected: boolean
  onClick(): void
  title: ReactNode
  hint?: ReactNode
  className?: string
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onClick}
      className={`relative min-h-14 rounded-control px-3 py-2 text-left transition-colors duration-[var(--motion-fast)] ${selected ? 'chip-selected' : 'bg-surface-2'} ${className}`}
    >
      <span className="block pr-5 text-body font-semibold">{title}</span>
      {hint != null && <span className="block text-label">{hint}</span>}
      {selected && <IconCheck width={16} height={16} className="absolute right-2 top-2 text-accent" />}
    </button>
  )
}
