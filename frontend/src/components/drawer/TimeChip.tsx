import { useRef, useState } from 'react'
import { addDays, todayISO } from '../../lib/dates'
import { hourToTime } from '../../lib/foodLog'
import { formatDayLabel } from '../../lib/format'
import type { ISODate } from '../../lib/types'
import { t } from '../../i18n'
import { IconChevronDown } from '../icons'
import { Sheet } from '../Sheet'
import { useBackLayer } from '../useBackLayer'
import { Chip } from '../ui/Chip'

const DAY_HOURS = Array.from({ length: 18 }, (_, i) => i + 6) // 06–23
const EARLY_HOURS = [0, 1, 2, 3, 4, 5]

/** Day as chips: yesterday, today, (tomorrow,) and any date via the system date picker. */
export function DayChips({ date, onChange, tomorrow = false }: { date: ISODate; onChange(d: ISODate): void; tomorrow?: boolean }) {
  const picker = useRef<HTMLInputElement>(null)
  const today = todayISO()
  const fixed = [addDays(today, -1), today, ...(tomorrow ? [addDays(today, 1)] : [])]
  const other = !fixed.includes(date)
  return (
    <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={t('Day')}>
      {fixed.map((d) => (
        <Chip key={d} radio selected={date === d} onClick={() => onChange(d)}>
          {formatDayLabel(d, today)}
        </Chip>
      ))}
      {/* The native date input sits on top of the chip, invisible: tapping it opens the system date picker. */}
      <span className="relative">
        <Chip radio selected={other} onClick={() => picker.current?.showPicker?.()}>
          {other ? formatDayLabel(date, today) : t('Date …')}
        </Chip>
        <input
          ref={picker}
          type="date"
          value={date}
          onChange={(e) => e.target.value && onChange(e.target.value)}
          className="pointer-events-none absolute inset-0 opacity-0"
          tabIndex={-1}
          aria-hidden
          data-testid="when-date"
        />
      </span>
    </div>
  )
}

/** Hour as a 6-column grid 06–23; "Earlier (00–05)" unfolds the night hours. */
export function HourGrid({ hour, onChange }: { hour: number; onChange(h: number): void }) {
  const [early, setEarly] = useState(hour < 6)
  return (
    <>
      <div className="grid grid-cols-6 gap-2" role="radiogroup" aria-label={t('Hour')}>
        {(early ? [...EARLY_HOURS, ...DAY_HOURS] : DAY_HOURS).map((h) => (
          <button
            key={h}
            type="button"
            role="radio"
            aria-checked={h === hour}
            onClick={() => onChange(h)}
            className={`h-11 rounded-control text-body tabular-nums ${h === hour ? 'chip-selected' : 'bg-surface-2'}`}
          >
            {hourToTime(h)}
          </button>
        ))}
      </div>
      {!early && (
        <button type="button" className="btn-text -ml-3" onClick={() => setEarly(true)}>
          {t('Earlier (00–05)')}
        </button>
      )}
    </>
  )
}

/**
 * "Today · 12:00" in the logger header ([E-06]): shows where entries land and opens a small "When?" sheet to change
 * the day (yesterday, today, any date) and the hour (06–23, "earlier" unfolds 00–05). A choice applies at once.
 */
export function TimeChip({ date, hour, onChange }: { date: ISODate; hour: number; onChange(date: ISODate, hour: number): void }) {
  const [open, setOpen] = useState(false)
  useBackLayer(open, () => setOpen(false))
  const label = `${formatDayLabel(date, todayISO())} · ${hourToTime(hour)}`
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-label={t('When: {when}', { when: label })}
        className="pressable hit-44 inline-flex h-9 shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-surface-2 px-3 text-label font-medium tabular-nums"
      >
        {label}
        <IconChevronDown width={16} height={16} aria-hidden />
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={t('When?')} size="auto">
        <div className="space-y-4 px-4 pb-5 pt-1">
          <DayChips date={date} onChange={(d) => onChange(d, hour)} />
          <HourGrid
            hour={hour}
            onChange={(h) => {
              onChange(date, h)
              setOpen(false)
            }}
          />
        </div>
      </Sheet>
    </>
  )
}
