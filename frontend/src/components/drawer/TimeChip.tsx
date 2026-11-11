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

/**
 * "Today · 12:00" in the logger header ([E-06]): shows where entries land and opens a small "When?" sheet to change
 * the day (yesterday, today, any date) and the hour (06–23, "earlier" unfolds 00–05). A choice applies at once.
 */
export function TimeChip({ date, hour, onChange }: { date: ISODate; hour: number; onChange(date: ISODate, hour: number): void }) {
  const [open, setOpen] = useState(false)
  const [early, setEarly] = useState(hour < 6)
  const picker = useRef<HTMLInputElement>(null)
  useBackLayer(open, () => setOpen(false))
  const today = todayISO()
  const yesterday = addDays(today, -1)
  const label = `${formatDayLabel(date, today)} · ${hourToTime(hour)}`
  const pickDay = (d: ISODate) => onChange(d, hour)
  const pickHour = (h: number) => {
    onChange(date, h)
    setOpen(false)
  }
  const hourButton = (h: number) => (
    <button
      key={h}
      type="button"
      role="radio"
      aria-checked={h === hour}
      onClick={() => pickHour(h)}
      className={`h-11 rounded-control text-body tabular-nums ${h === hour ? 'chip-selected' : 'bg-surface-2'}`}
    >
      {hourToTime(h)}
    </button>
  )
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setEarly(hour < 6)
          setOpen(true)
        }}
        aria-haspopup="dialog"
        aria-label={t('When: {when}', { when: label })}
        className="pressable hit-44 inline-flex h-9 shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-surface-2 px-3 text-label font-medium tabular-nums"
      >
        {label}
        <IconChevronDown width={16} height={16} aria-hidden />
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={t('When?')} size="auto">
        <div className="space-y-4 px-4 pb-5 pt-1">
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={t('Day')}>
            <Chip radio selected={date === yesterday} onClick={() => pickDay(yesterday)}>
              {t('Yesterday')}
            </Chip>
            <Chip radio selected={date === today} onClick={() => pickDay(today)}>
              {t('Today')}
            </Chip>
            {/* The native date input sits on top of the chip, invisible: tapping it opens the system date picker. */}
            <span className="relative">
              <Chip radio selected={date !== today && date !== yesterday} onClick={() => picker.current?.showPicker?.()}>
                {date !== today && date !== yesterday ? formatDayLabel(date, today) : t('Date …')}
              </Chip>
              <input
                ref={picker}
                type="date"
                value={date}
                onChange={(e) => e.target.value && pickDay(e.target.value)}
                className="pointer-events-none absolute inset-0 opacity-0"
                tabIndex={-1}
                aria-hidden
                data-testid="when-date"
              />
            </span>
          </div>
          <div className="grid grid-cols-6 gap-2" role="radiogroup" aria-label={t('Hour')}>
            {(early ? [...EARLY_HOURS, ...DAY_HOURS] : DAY_HOURS).map(hourButton)}
          </div>
          {!early && (
            <button type="button" className="btn-text" onClick={() => setEarly(true)}>
              {t('Earlier (00–05)')}
            </button>
          )}
        </div>
      </Sheet>
    </>
  )
}
