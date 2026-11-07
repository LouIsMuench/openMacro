import { formatDate, isoToLocalDate } from '../../lib/format'
import type { ISODate } from '../../lib/types'
import { t } from '../../i18n'

/** Pill outline that fills clockwise with the day's calorie progress (neutral colour, also when over). */
export function DayPill({
  date,
  selected,
  fraction,
  isToday,
  onClick,
}: {
  date: ISODate
  selected: boolean
  fraction: number
  isToday: boolean
  onClick(): void
}) {
  const d = isoToLocalDate(date)
  return (
    <button
      onClick={onClick}
      className="relative flex h-[66px] w-[42px] shrink-0 flex-col items-center justify-center"
      aria-pressed={selected}
      data-date={date}
    >
      <svg className="absolute inset-0" width="42" height="66" viewBox="0 0 42 66" aria-hidden>
        <rect
          x="2"
          y="2"
          width="38"
          height="62"
          rx="19"
          fill={selected ? 'var(--color-surface-3)' : 'none'}
          stroke="var(--color-surface-3)"
          strokeWidth="2.5"
        />
        {fraction > 0 && (
          <rect
            x="2"
            y="2"
            width="38"
            height="62"
            rx="19"
            fill="none"
            stroke="var(--color-kcal)"
            strokeWidth="2.5"
            pathLength={100}
            strokeDasharray={`${Math.min(1, fraction) * 100} 100`}
            strokeLinecap="round"
          />
        )}
      </svg>
      <span className="relative text-lg font-semibold leading-none">{d.getDate()}</span>
      <span className="relative mt-1 text-[11px] text-muted">{formatDate(date, 'dayName').slice(0, 2)}</span>
      {isToday && <span className="relative mt-0.5 h-1 w-1 rounded-full bg-text" />}
      {/* Full date for screen readers; the visible day number stays part of the name. */}
      <span className="sr-only">
        {formatDate(date, 'weekdayYear')}
        {isToday ? `, ${t('Today')}` : ''}
      </span>
    </button>
  )
}
