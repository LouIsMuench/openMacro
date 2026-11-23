import { useEffect, useState } from 'react'
import { addDays, todayISO } from '../lib/dates'
import { hourOf, hourToTime } from '../lib/foodLog'
import { formatDayLabel } from '../lib/format'
import type { ISODate } from '../lib/types'
import { undoable, undoableLog } from '../store/undo'
import { useStore } from '../store/useStore'
import { useUI } from '../store/useUI'
import { t, tn } from '../i18n'
import { DayChips, HourGrid } from './drawer/TimeChip'
import { MultiDateCalendar } from './MultiDateCalendar'
import { Segmented } from './Segmented'
import { Sheet } from './Sheet'
import { Switch } from './ui/Switch'

/**
 * "Where to?" ([C-03]): copy or move entries straight to a day and hour — nothing to paste later. "Several days"
 * opens a month calendar (single dates or ranges) and puts the entries on every chosen day at once. With entries
 * from several hours, "Keep the times" (default on) keeps each entry's own time. Applies with undo; one target day
 * is shown afterwards with the entries highlighted, several days leave the journal where it is.
 */
export function TargetSheet() {
  const target = useUI((s) => s.target)
  const logs = useStore((s) => s.foodLogs)
  const entries = target ? logs.filter((l) => target.ids.includes(l.id)) : []
  const sourceHours = [...new Set(entries.map((e) => hourOf(e.time)))]
  const sourceDates = [...new Set(entries.map((e) => e.date))]
  const several = sourceHours.length > 1
  const [date, setDate] = useState<ISODate>(todayISO())
  const [hour, setHour] = useState(12)
  const [keep, setKeep] = useState(true)
  const [span, setSpan] = useState<'one' | 'several'>('one')
  const [dates, setDates] = useState<ISODate[]>([])
  // biome-ignore lint/correctness/useExhaustiveDependencies: start values once per request
  useEffect(() => {
    if (!target) return
    const source = entries[0]?.date ?? todayISO()
    // Copying: next day by default (the most common case); moving: the same day, another hour.
    setDate(target.mode === 'copy' ? addDays(source, 1) : source)
    setHour(sourceHours[0] ?? 12)
    setKeep(true)
    setSpan('one')
    setDates([])
  }, [target])
  const close = () => useUI.getState().set({ target: null })
  if (!target) return null
  const keepTimes = several && keep
  const multi = span === 'several'
  const move = target.mode === 'move'
  const apply = () => {
    const { copyFoodLogs, moveFoodLogs, copyFoodLogsToDates } = useStore.getState()
    const time = keepTimes ? undefined : hourToTime(hour)
    const ids = target.ids
    close()
    if (multi) {
      const days = tn(dates.length, '{n} day', '{n} days')
      // A single chosen day behaves like "One day" (navigate there, entries keep their ids when moved).
      if (dates.length > 1) {
        undoable(move ? t('Moved to {days}', { days }) : t('Copied to {days}', { days }), () => copyFoodLogsToDates(ids, dates, time, move))
        return
      }
    }
    const day = multi ? dates[0] : date
    const where = `${formatDayLabel(day, todayISO())}${time ? ` ${time}` : ''}`
    useUI.getState().selectDate(day)
    if (move) undoableLog(t('Moved to {where}', { where }), keepTimes ? sourceHours[0] : hour, () => moveFoodLogs(ids, day, time), ids)
    else undoableLog(t('Copied to {where}', { where }), keepTimes ? sourceHours[0] : hour, () => copyFoodLogs(ids, day, time))
  }
  const n = dates.length
  const action = multi
    ? move
      ? t('Move to {days}', { days: tn(n, '{n} day', '{n} days') })
      : t('Copy to {days}', { days: tn(n, '{n} day', '{n} days') })
    : move
      ? t('Move here')
      : t('Copy here')
  return (
    <Sheet
      open
      onClose={close}
      title={t('Where to?')}
      size="auto"
      footer={
        <div className="px-4 py-3">
          <button className="btn btn-primary w-full" onClick={apply} disabled={!entries.length || (multi && n === 0)}>
            {action}
          </button>
        </div>
      }
    >
      <div className="space-y-4 px-4 pb-4 pt-1">
        <p className="text-body text-muted">{target.label}</p>
        <Segmented
          stretch
          tone="select"
          label={t('Days')}
          value={span}
          onChange={setSpan}
          options={[
            ['one', t('One day')],
            ['several', t('Several days')],
          ]}
        />
        {multi ? (
          <MultiDateCalendar selected={dates} onChange={setDates} blocked={sourceDates} start={addDays(sourceDates[0] ?? todayISO(), 1)} />
        ) : (
          <DayChips date={date} onChange={setDate} tomorrow />
        )}
        {several && (
          <div className="flex min-h-11 items-center justify-between gap-3">
            <span className="text-body">{t('Keep the times')}</span>
            <Switch checked={keep} onChange={setKeep} label={t('Keep the times')} />
          </div>
        )}
        {!keepTimes && <HourGrid hour={hour} onChange={setHour} />}
      </div>
    </Sheet>
  )
}
