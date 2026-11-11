import { useEffect, useState } from 'react'
import { addDays, todayISO } from '../lib/dates'
import { hourToTime } from '../lib/foodLog'
import { formatDayLabel } from '../lib/format'
import type { ISODate } from '../lib/types'
import { undoableLog } from '../store/undo'
import { useStore } from '../store/useStore'
import { useUI } from '../store/useUI'
import { t } from '../i18n'
import { DayChips, HourGrid } from './drawer/TimeChip'
import { Sheet } from './Sheet'
import { Switch } from './ui/Switch'

const hourOf = (time: string | null | undefined) => Number((time ?? '12:00').slice(0, 2))

/**
 * "Where to?" ([C-03]): copy or move entries straight to a day and hour — nothing to paste later. With
 * entries from several hours, "Keep the times" (default on) keeps each entry's own time. Applies with undo, then
 * shows the target day with the entries highlighted.
 */
export function TargetSheet() {
  const target = useUI((s) => s.target)
  const logs = useStore((s) => s.foodLogs)
  const entries = target ? logs.filter((l) => target.ids.includes(l.id)) : []
  const sourceHours = [...new Set(entries.map((e) => hourOf(e.time)))]
  const several = sourceHours.length > 1
  const [date, setDate] = useState<ISODate>(todayISO())
  const [hour, setHour] = useState(12)
  const [keep, setKeep] = useState(true)
  // biome-ignore lint/correctness/useExhaustiveDependencies: start values once per request
  useEffect(() => {
    if (!target) return
    const source = entries[0]?.date ?? todayISO()
    // Copying: next day by default (the most common case); moving: the same day, another hour.
    setDate(target.mode === 'copy' ? addDays(source, 1) : source)
    setHour(sourceHours[0] ?? 12)
    setKeep(true)
  }, [target])
  const close = () => useUI.getState().set({ target: null })
  if (!target) return null
  const keepTimes = several && keep
  const apply = () => {
    const { copyFoodLogs, moveFoodLogs } = useStore.getState()
    const time = keepTimes ? undefined : hourToTime(hour)
    const where = `${formatDayLabel(date, todayISO())}${time ? ` ${time}` : ''}`
    const ids = target.ids
    close()
    useUI.getState().selectDate(date)
    if (target.mode === 'move') undoableLog(t('Moved to {where}', { where }), keepTimes ? sourceHours[0] : hour, () => moveFoodLogs(ids, date, time), ids)
    else undoableLog(t('Copied to {where}', { where }), keepTimes ? sourceHours[0] : hour, () => copyFoodLogs(ids, date, time))
  }
  return (
    <Sheet
      open
      onClose={close}
      title={t('Where to?')}
      size="auto"
      footer={
        <div className="px-4 py-3">
          <button className="btn btn-primary w-full" onClick={apply} disabled={!entries.length}>
            {target.mode === 'move' ? t('Move here') : t('Copy here')}
          </button>
        </div>
      }
    >
      <div className="space-y-4 px-4 pb-4 pt-1">
        <p className="text-body text-muted">{target.label}</p>
        <DayChips date={date} onChange={setDate} tomorrow />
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
