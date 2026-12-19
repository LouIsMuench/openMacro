import { t } from '../../i18n'
import { eu, fmt0, fmtE } from '../../lib/format'

type Values = { calories?: number | null; protein?: number | null; fat?: number | null; carbs?: number | null }

/**
 * "317 kcal · 15 P · 7 F · 45 C": energy and macros of an amount, one order everywhere (P, F, C). Calories stay
 * neutral; each macro carries its data colour. Inline, so it can follow other text in a line. `format` sets the
 * grams' precision (default whole grams).
 */
export function MacroLine({
  values,
  format = fmt0,
  className = '',
}: {
  values: Values
  format?: (n: number | null | undefined) => string
  className?: string
}) {
  return (
    <span className={className}>
      <span className="whitespace-nowrap">
        {fmtE(values.calories)} {eu()}
      </span>{' '}
      · <span className="whitespace-nowrap text-protein">{`${format(values.protein)} ${t('P')}`}</span> ·{' '}
      <span className="whitespace-nowrap text-fat">{`${format(values.fat)} ${t('F')}`}</span> ·{' '}
      <span className="whitespace-nowrap text-carbs">{`${format(values.carbs)} ${t('C')}`}</span>
    </span>
  )
}
