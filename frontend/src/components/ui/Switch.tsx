/**
 * On/off switch (4.4, [M-03]): a real `role="switch"` button with a 44 px hit area. "On" is the action colour,
 * "off" a neutral track – no other colour.
 */
export function Switch({
  checked,
  onChange,
  label,
  disabled = false,
  className = '',
}: {
  checked: boolean
  onChange(checked: boolean): void
  label: string
  disabled?: boolean
  className?: string
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`hit-44 relative inline-flex h-[26px] w-11 shrink-0 items-center rounded-full transition-colors duration-[var(--motion-fast)] disabled:opacity-40 ${checked ? 'bg-accent' : 'bg-surface-3 shadow-[inset_0_0_0_1px_var(--color-border)]'} ${className}`}
    >
      <span
        aria-hidden
        className={`absolute left-0.5 h-[22px] w-[22px] rounded-full transition-transform duration-[var(--motion-fast)] ease-[var(--ease-spring)] ${checked ? 'translate-x-[18px] bg-on-accent' : 'bg-surface'}`}
      />
    </button>
  )
}
