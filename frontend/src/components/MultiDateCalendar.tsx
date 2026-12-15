import { useState } from 'react'
import { addMonths, monthGrid, monthStart, tapRange, toggleDate } from '../lib/dateSelection'
import { todayISO } from '../lib/dates'
import { formatDate } from '../lib/format'
import type { ISODate } from '../lib/types'
import { t, tn } from '../i18n'
import { IconChevron } from './icons'
import { Segmented } from './Segmented'
import { IconButton } from './ui/IconButton'

/**
 * Month calendar for choosing several days ("Copy to several days"). Two ways to pick: "Dates" toggles single
 * days, "Ranges" takes a first and a last day and adds everything in between. `blocked` days (the source day)
 * cannot be chosen. Selected days follow the selection rule (`chip-selected`), today is accent text.
 */
export function MultiDateCalendar({
  selected,
  onChange,
  blocked = [],
  start,
}: {
  selected: ISODate[]
  onChange(dates: ISODate[]): void
  blocked?: ISODate[]
  /** Month shown first (any day in it). */
  start: ISODate
}) {
  const today = todayISO()
  const [month, setMonth] = useState(() => monthStart(start))
  const [mode, setMode] = useState<'dates' | 'ranges'>('dates')
  const [anchor, setAnchor] = useState<ISODate | null>(null)
  const weeks = monthGrid(month)

  const tap = (d: ISODate) => {
    if (mode === 'dates') return onChange(toggleDate(selected, d))
    const next = tapRange({ selected, anchor }, d, blocked)
    setAnchor(next.anchor)
    onChange(next.selected)
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <span className="text-body text-muted">{tn(selected.length, '{n} day selected', '{n} days selected')}</span>
        <Segmented
          size="sm"
          label={t('Selection mode')}
          value={mode}
          onChange={(m) => {
            setMode(m)
            setAnchor(null)
          }}
          options={[
            ['dates', t('Dates')],
            ['ranges', t('Ranges')],
          ]}
        />
      </div>
      <div className="flex items-center gap-1">
        <span className="flex-1 text-section" aria-live="polite">
          {formatDate(month, 'month')}
        </span>
        <IconButton label={t('Previous month')} onClick={() => setMonth(addMonths(month, -1))}>
          <IconChevron width={20} height={20} className="rotate-180" />
        </IconButton>
        <IconButton label={t('Next month')} onClick={() => setMonth(addMonths(month, 1))}>
          <IconChevron width={20} height={20} />
        </IconButton>
      </div>
      <div className="grid gap-y-1">
        <div className="grid grid-cols-7" aria-hidden>
          {weeks[0].map(({ date }) => (
            <span key={date} className="text-center text-label text-muted">
              {formatDate(date, 'dayLetter')}
            </span>
          ))}
        </div>
        {weeks.map((week) => (
          <div key={week[0].date} className="grid grid-cols-7">
            {week.map(({ date, inMonth }) => {
              const isSelected = selected.includes(date)
              const isAnchor = anchor === date
              const isBlocked = blocked.includes(date)
              return (
                <span key={date} className="grid place-items-center">
                  <button
                    type="button"
                    aria-pressed={isSelected || isAnchor}
                    aria-label={formatDate(date, 'weekdayYear')}
                    aria-current={date === today ? 'date' : undefined}
                    disabled={isBlocked}
                    onClick={() => tap(date)}
                    className={`hit-44 grid h-11 w-11 place-items-center rounded-full text-body tabular-nums transition-colors duration-[var(--motion-fast)] disabled:opacity-30 ${
                      isSelected || isAnchor ? 'chip-selected' : ''
                    } ${isAnchor ? 'font-semibold' : ''} ${date === today && !isSelected ? 'font-semibold text-accent' : ''} ${inMonth ? '' : 'text-muted opacity-60'}`}
                  >
                    {Number(date.slice(8))}
                  </button>
                </span>
              )
            })}
          </div>
        ))}
      </div>
      {mode === 'ranges' && (
        <p className="text-label text-muted" role="status">
          {anchor ? t('Now tap the last day.') : t('Tap the first and the last day of a range.')}
        </p>
      )}
    </div>
  )
}
