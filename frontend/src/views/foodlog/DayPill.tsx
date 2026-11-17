import { ProgressBar } from '../../components/ui/ProgressBar'
import { formatDate, isoToLocalDate } from '../../lib/format'
import type { ISODate } from '../../lib/types'
import { t } from '../../i18n'

/**
 * One day in the week strip: weekday (accent for today), the day number in a circle (select fill with an accent edge
 * when selected) and a short stroke that fills with the day's calorie progress (same colour when over).
 */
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
    <button onClick={onClick} className="pressable flex w-11 shrink-0 flex-col items-center gap-1 py-1" aria-pressed={selected} data-date={date}>
      <span className={`text-micro ${isToday ? 'font-semibold text-accent' : 'text-muted'}`} aria-hidden>
        {formatDate(date, 'dayName').slice(0, 2)}
      </span>
      <span
        className={`grid h-9 w-9 place-items-center rounded-full text-body font-semibold tabular-nums ${selected ? 'bg-select text-on-select shadow-[inset_0_0_0_1.5px_var(--color-accent)]' : ''}`}
      >
        {d.getDate()}
      </span>
      <ProgressBar fraction={fraction} color="var(--color-text)" animate={false} className="h-[3px] w-6" />
      {/* Full date for screen readers; the visible day number stays part of the name. */}
      <span className="sr-only">
        {formatDate(date, 'weekdayYear')}
        {isToday ? `, ${t('Today')}` : ''}
      </span>
    </button>
  )
}
