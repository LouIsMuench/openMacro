/**
 * Pill-shaped segmented control (radio group) used for every "A | B | C" switch in the app.
 * `stretch` makes it full width with equal segments; otherwise it hugs its content (centered with `className`).
 */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
  stretch = false,
  size = 'md',
  className = '',
}: {
  value: T
  options: readonly (readonly [NoInfer<T>, string])[]
  onChange(value: NoInfer<T>): void
  label: string
  stretch?: boolean
  size?: 'sm' | 'md'
  className?: string
}) {
  return (
    <div className={`segmented flex rounded-full bg-surface-2 p-1 text-sm ${stretch ? 'w-full' : 'w-fit'} ${className}`} role="radiogroup" aria-label={label}>
      {options.map(([v, text]) => (
        <button
          key={v}
          type="button"
          role="radio"
          aria-checked={value === v}
          onClick={() => onChange(v)}
          className={`rounded-full ${size === 'sm' ? 'px-3 py-1' : 'px-4 py-1.5'} ${stretch ? 'flex-1' : ''} ${value === v ? 'bg-text text-bg' : 'text-text'}`}
        >
          {text}
        </button>
      ))}
    </div>
  )
}
