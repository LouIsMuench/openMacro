import { t } from '../../i18n'

/**
 * Name field with "Save" beside it (saving or renaming a meal). Controlled: the parent keeps the text and decides
 * when the form shows. `onSubmit` gets the trimmed name and is never called with an empty one. `disableWhenEmpty`
 * greys out "Save" while the field is empty.
 */
export function NameForm({
  value,
  onChange,
  onSubmit,
  placeholder,
  className,
  disableWhenEmpty = true,
}: {
  value: string
  onChange(value: string): void
  onSubmit(name: string): void
  placeholder?: string
  className?: string
  disableWhenEmpty?: boolean
}) {
  return (
    <form
      className={className ? `flex gap-2 ${className}` : 'flex gap-2'}
      onSubmit={(e) => {
        e.preventDefault()
        if (value.trim()) onSubmit(value.trim())
      }}
    >
      <input className="field" placeholder={placeholder} value={value} aria-label={t('Meal name')} onChange={(e) => onChange(e.target.value)} autoFocus />
      <button type="submit" className="btn" disabled={disableWhenEmpty ? !value.trim() : undefined}>
        {t('Save')}
      </button>
    </form>
  )
}
