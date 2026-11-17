/** Optional per-option extras (see `Segmented`). */
export type SegmentExtra = { disabled?: boolean; name?: string }

/**
 * Segmented control (radio group) used for every "A | B | C" switch in the app: equal segments on a track, with a
 * thumb that slides under the chosen one. A CSS transition on `transform` starts from the thumb's current position,
 * so a quick second tap redirects it mid-way. `stretch` makes it full width; otherwise it hugs its content.
 * Both sizes are 36 px high; each segment has a 44 px hit area (`hit-44`), `sm` only uses smaller text.
 * An option may carry a third element: `disabled` greys it out, `name` is its accessible name when the visible
 * text is short (e.g. a unit), read instead of the text.
 */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
  stretch = false,
  size = 'md',
  tone = 'surface',
  className = '',
}: {
  value: T
  options: readonly (readonly [NoInfer<T>, string] | readonly [NoInfer<T>, string, SegmentExtra])[]
  onChange(value: NoInfer<T>): void
  label: string
  stretch?: boolean
  size?: 'sm' | 'md'
  /** 'select': the chosen segment follows the selection rule (chip-selected) — for option choices in sheets. */
  tone?: 'surface' | 'select'
  className?: string
}) {
  const index = options.findIndex(([v]) => v === value)
  return (
    <div
      className={`segmented hit-44 relative grid h-9 grid-flow-col auto-cols-fr rounded-control bg-surface-2 p-0.5 ${size === 'sm' ? 'text-label' : 'text-body'} ${stretch ? 'w-full' : 'w-fit'} ${className}`}
      role="radiogroup"
      aria-label={label}
    >
      <span
        aria-hidden
        className={`segmented-thumb pointer-events-none absolute inset-y-0.5 left-0.5 rounded-[calc(var(--radius-control)-2px)] ${tone === 'select' ? 'chip-selected' : 'bg-surface'} transition-transform duration-[var(--motion-base)] ease-[var(--ease-spring)] ${index < 0 ? 'opacity-0' : ''}`}
        style={{ width: `calc((100% - 0.25rem) / ${options.length})`, transform: `translateX(${Math.max(0, index) * 100}%)` }}
      />
      {options.map(([v, text, extra]) => (
        <button
          key={v}
          type="button"
          role="radio"
          aria-checked={value === v}
          disabled={extra?.disabled || undefined}
          onClick={() => onChange(v)}
          className={`hit-44 relative h-8 whitespace-nowrap rounded-control ${size === 'sm' ? 'px-3' : 'px-2'} ${value === v ? (tone === 'select' ? 'font-semibold text-on-select' : 'font-semibold text-text') : 'text-muted'}${extra?.disabled ? ' disabled:opacity-40' : ''}`}
        >
          {extra?.name != null ? (
            <>
              <span aria-hidden>{text}</span>
              <span className="sr-only">{extra.name}</span>
            </>
          ) : (
            text
          )}
        </button>
      ))}
    </div>
  )
}
