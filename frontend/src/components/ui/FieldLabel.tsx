import { t } from '../../i18n'

/**
 * Label above a form field; a required field says so on the right.
 * `variant="label"` (default): small muted label, long text truncated, "required" in the same style (food editor).
 * `variant="body"`: body-size label in medium weight, "Required" small and muted (recipe builder).
 */
export function FieldLabel({
  text,
  required,
  variant = 'label',
  className = '',
}: {
  text: string
  required?: boolean
  variant?: 'label' | 'body'
  className?: string
}) {
  if (variant === 'body') {
    return (
      <span className={`mb-1.5 flex justify-between text-body font-medium ${className}`}>
        {text}
        {required && <span className="text-label font-normal text-muted">{t('Required')}</span>}
      </span>
    )
  }
  return (
    <span className={`mb-1 flex items-baseline justify-between gap-2 text-label text-muted ${className}`}>
      <span className="min-w-0 truncate">{text}</span>
      {required && <span>{t('required')}</span>}
    </span>
  )
}
