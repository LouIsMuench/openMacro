import { t } from '../../i18n'
import { IconInfo } from '../icons'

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

/**
 * Error line under a field or a section: info icon and text, no colour (4.4). Renders nothing without text.
 * `alert` (default) announces it (`role="alert"`); `as="p"` for a paragraph outside a label.
 */
export function FieldError({
  text,
  alert = true,
  as: Tag = 'span',
  className = 'mt-1',
}: {
  text?: string | null
  alert?: boolean
  as?: 'span' | 'p'
  className?: string
}) {
  if (!text) return null
  return (
    <Tag role={alert ? 'alert' : undefined} className={`${className} flex items-start gap-1.5 text-label`}>
      <IconInfo width={16} height={16} className="mt-px shrink-0" />
      {text}
    </Tag>
  )
}
