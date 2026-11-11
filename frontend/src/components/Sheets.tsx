import { useEffect, useMemo, useRef, useState } from 'react'
import { todayISO } from '../lib/dates'
import { hourToTime, sumNutrients } from '../lib/foodLog'
import { defaultMealName, mealFromEntries } from '../lib/meals'
import type { ISODate } from '../lib/types'
import { ConfirmSheet } from './ConfirmSheet'
import { TimeChip } from './drawer/TimeChip'
import { entryMenu } from './entryMenu'
import { Menu } from './ui/Menu'
import { eu, fmt0, fmtE, formatDate, formatDayLabel, kg1, parseNum, signed, fmtW, fromW, isImperial, toW, wu, readingsText } from '../lib/format'
import { previewTrend } from '../lib/preview'
import { lastWeighIn } from '../lib/nextActions'
import { useDayLogs } from '../store/selectors'
import { undoable, undoableLog } from '../store/undo'
import { newId, useStore } from '../store/useStore'
import { useUI } from '../store/useUI'
import { IconBarcode, IconBolt, IconBurger, IconCalendar, IconChevron, IconCopy, IconMove, IconScale, IconTrash, IconCheck } from './icons'
import { Sheet } from './Sheet'
import { ListRow } from './ui/ListRow'
import { t, tn } from '../i18n'
import { NumInput } from './Numpad'

/** Long press on "+": three shortcuts into the same logger (or the weight sheet). Everything here is reachable without it. */
export function QuickActionsSheet() {
  const open = useUI((s) => s.sheet === 'quickActions')
  const { openSheet, logFood, openWeight } = useUI.getState()
  return (
    <Sheet open={open} onClose={() => openSheet(null)} title={t('Quick actions')} size="auto">
      <div className="divide-y divide-line pb-4">
        <ListRow Icon={IconBarcode} title={t('Scan barcode')} onClick={() => logFood('scan')} />
        <ListRow Icon={IconBolt} title={t('Quick entry')} onClick={() => logFood('quick')} />
        <ListRow Icon={IconScale} title={t('Weight')} onClick={() => openWeight()} />
      </div>
    </Sheet>
  )
}

/** Scale weight + steps. Opens on today (or the day it was opened for); the date can be changed (not into the future). */
export function WeightSheet() {
  const open = useUI((s) => s.sheet === 'weight')
  const today = todayISO()
  const [date, setDate] = useState(today)
  const picker = useRef<HTMLInputElement>(null)
  const presetDate = useUI((s) => s.weightDate)
  useEffect(() => {
    if (open) setDate(presetDate ?? todayISO())
  }, [open, presetDate])
  const day = useStore((s) => s.days[date])
  const { logDay } = useStore.getState()
  const { openSheet } = useUI.getState()
  const [w, setW] = useState('')
  const [steps, setSteps] = useState('')
  const [fat, setFat] = useState('')
  const days = useStore((s) => s.days)
  // The last weigh-in before this day: a suggestion (placeholder), never copied in by itself.
  const last = useMemo(() => lastWeighIn(days, date, 60), [days, date])
  // The field holds the weight in the chosen unit (kg or lb); everything else works in kg.
  const typed = parseNum(w)
  const typedKg = typed == null ? null : fromW(typed)
  const kgNow = typedKg != null && typedKg > 20 ? typedKg : null
  const nudge = (delta: number) => {
    const base = kgNow != null ? typed : toW(last?.kg)
    if (base == null) return
    setW(kg1(Math.round((base + delta) * 10) / 10))
  }
  // What the field showed when the sheet opened: saving it unchanged keeps the stored kg exactly
  // (a lb value rounded to one decimal would otherwise move it by a few grams).
  const shown = useRef('')
  const startDate = useStore((s) => s.startDate)
  const initialTrendWeight = useStore((s) => s.initialTrendWeight)
  // Recomputed when the data changes too (e.g. a Health Connect sync while the sheet is open).
  const preview = useMemo(() => {
    if (kgNow == null) return null
    const { before, after } = previewTrend({ days, startDate, initialTrendWeight }, date, kgNow, todayISO())
    return after == null ? null : { after, change: before == null ? null : after - before }
  }, [kgNow, date, days, startDate, initialTrendWeight])

  useEffect(() => {
    if (!open) return
    const text = day?.scaleWeight != null ? (isImperial() ? kg1(toW(day.scaleWeight)) : String(day.scaleWeight)) : ''
    shown.current = text
    setW(text)
    setSteps(day?.steps != null ? String(day.steps) : '')
    setFat(day?.fatPercent != null ? String(day.fatPercent) : '')
  }, [open, day?.scaleWeight, day?.steps, day?.fatPercent])

  const save = () => {
    const st = parseNum(steps)
    const f = parseNum(fat)
    const scaleWeight = w === shown.current && day?.scaleWeight != null ? day.scaleWeight : kgNow != null ? Math.round(kgNow * 100) / 100 : null
    const patch = {
      scaleWeight,
      // Body fat belongs to a weigh-in (same as the data manager).
      fatPercent: scaleWeight != null && f != null && f > 0 && f < 70 ? Math.round(f * 10) / 10 : null,
      steps: st != null && st >= 1000 ? Math.round(st) : null,
    }
    undoable(scaleWeight != null ? t('Weight {kg} {wu} saved', { kg: fmtW(scaleWeight) }) : t('Saved'), () => logDay(date, patch))
    openSheet(null)
  }
  // Removes the weigh-in of this day (scale weight and body fat); steps stay.
  const remove = () => {
    undoable(t('Weigh-in deleted'), () => logDay(date, { scaleWeight: null, fatPercent: null }))
    openSheet(null)
  }

  return (
    <Sheet open={open} onClose={() => openSheet(null)} title={t('Weight')} size="auto">
      <form
        className="space-y-4 p-5"
        onSubmit={(e) => {
          e.preventDefault()
          save()
        }}
      >
        <div className="relative flex justify-center">
          <button
            type="button"
            className="flex items-center gap-1.5 rounded-full bg-surface-2 px-4 py-2 text-body font-medium"
            aria-label={t('Date: {date}', { date: formatDate(date, 'weekdayYear') })}
            onClick={() => picker.current?.showPicker?.()}
          >
            <IconCalendar width={16} height={16} />
            {formatDayLabel(date, today)}
            <IconChevron width={16} height={16} className="rotate-90" />
          </button>
          <input
            ref={picker}
            type="date"
            value={date}
            max={today}
            onChange={(e) => e.target.value && e.target.value <= today && setDate(e.target.value)}
            className="pointer-events-none absolute inset-0 opacity-0"
            tabIndex={-1}
            aria-hidden
            data-testid="weight-date"
          />
        </div>
        <div className="rounded-card bg-surface-2 p-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              className="pressable grid h-12 w-12 shrink-0 place-items-center rounded-full bg-surface-3 text-value"
              aria-label={t('0.1 {wu} less')}
              onClick={() => nudge(-0.1)}
            >
              −
            </button>
            <label className="flex min-w-0 flex-1 flex-col items-center">
              <span className="text-label text-muted">{t('Scale weight')}</span>
              <span className="flex items-baseline gap-1">
                <NumInput
                  unit={wu()}
                  className="w-32 bg-transparent text-center text-hero font-semibold tabular-nums outline-none placeholder:text-muted/60"
                  placeholder={last ? fmtW(last.kg) : '–'}
                  value={w}
                  onChange={(v) => setW(v)}
                  aria-label={t('Scale weight')}
                  autoFocus
                />
                <span className="text-body text-muted">{wu()}</span>
              </span>
            </label>
            <button
              type="button"
              className="pressable grid h-12 w-12 shrink-0 place-items-center rounded-full bg-surface-3 text-value"
              aria-label={t('0.1 {wu} more')}
              onClick={() => nudge(0.1)}
            >
              +
            </button>
          </div>
          <p className="mt-2 text-center text-label text-muted" data-testid="weight-hint">
            {preview
              ? t('Trend afterwards {kg} {wu} · {change} {wu}', {
                  kg: fmtW(preview.after),
                  change: preview.change == null ? '–' : signed(Math.round(toW(preview.change)! * 10) / 10, kg1),
                })
              : last
                ? t('Suggestion from your last value ({day}, {kg} {wu}) – − / + start there', {
                    day: formatDayLabel(last.date, today),
                    kg: fmtW(last.kg),
                  })
                : ''}
          </p>
          {day?.weighIns && day.weighIns.length > 1 && (
            <p className="mt-1 text-center text-label text-muted tabular-nums" data-testid="weight-readings">
              {t('Readings: {list}', { list: readingsText(day.weighIns) })}
            </p>
          )}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <label className="block rounded-card bg-surface-2 p-4">
            <span className="text-label text-muted">{t('Body fat (%)')}</span>
            <NumInput
              label={t('Body fat (%)')}
              className="w-full bg-transparent text-value font-semibold tabular-nums outline-none"
              placeholder="–"
              value={fat}
              onChange={(v) => setFat(v)}
            />
          </label>
          <label className="block rounded-card bg-surface-2 p-4">
            <span className="text-label text-muted">
              {t('Steps')}
              {day?.sources?.steps === 'health' ? ` · ${t('Health Connect')}` : ''}
            </span>
            <NumInput
              label={t('Steps')}
              className="w-full bg-transparent text-value font-semibold tabular-nums outline-none"
              integer
              placeholder="–"
              value={steps}
              onChange={(v) => setSteps(v)}
            />
          </label>
        </div>
        <button type="submit" className="btn btn-primary w-full !py-3 text-body">
          {t('Save')}
        </button>
        {day?.scaleWeight != null && (
          <button type="button" className="btn w-full !py-3 text-body" onClick={remove}>
            <IconTrash width={20} height={20} />
            {t('Delete weigh-in')}
          </button>
        )}
      </form>
    </Sheet>
  )
}

/** Hour menu (tap on a time in the timeline): save the hour as a meal, copy / move it, delete its entries. */
export function HourSheet() {
  const open = useUI((s) => s.sheet === 'hour')
  const hour = useUI((s) => s.sheetHour)
  const date = useUI((s) => s.selectedDate)
  const logs = useDayLogs(date)
  const { saveMeal, deleteFoodLogs } = useStore.getState()
  const { openSheet, openTarget, showToast } = useUI.getState()
  const [name, setName] = useState<string | null>(null)
  useEffect(() => {
    if (open) setName(null)
  }, [open])
  if (!open || hour == null) return null
  const entries = logs.filter((l) => Number((l.time ?? '12:00').slice(0, 2)) === hour)
  const sum = sumNutrients(entries)
  const time = hourToTime(hour)
  const close = () => openSheet(null)
  const label = `${formatDayLabel(date, todayISO())} ${time}`

  const save = (mealName: string) => {
    const { meal, skipped } = mealFromEntries(newId(), mealName, entries, useStore.getState().foods)
    if (!meal.items.length) {
      showToast(t('Nothing to save – quick adds can’t be part of a meal'))
      return
    }
    saveMeal(meal)
    showToast(
      `${t('Meal “{name}” saved', { name: meal.name })}${skipped.length ? ` (${tn(skipped.length, '{n} quick add left out', '{n} quick adds left out')})` : ''}`,
    )
    close()
  }

  return (
    <Sheet open onClose={close} title={time} size="auto">
      <div className="divide-y divide-line py-2">
        <p className="px-4 pb-2 text-center text-label text-muted">
          {formatDayLabel(date, todayISO())} · {tn(entries.length, '{n} entry', '{n} entries')} · {fmtE(sum.calories)} {eu()}
        </p>
        {name == null ? (
          <ListRow Icon={IconBurger} title={t('Save as meal')} onClick={() => setName(defaultMealName(hour))} />
        ) : (
          <form
            className="flex gap-2 px-4 py-3"
            onSubmit={(e) => {
              e.preventDefault()
              if (name.trim()) save(name.trim())
            }}
          >
            <input className="field" value={name} onChange={(e) => setName(e.target.value)} aria-label={t('Meal name')} autoFocus />
            <button type="submit" className="btn" disabled={!name.trim()}>
              {t('Save')}
            </button>
          </form>
        )}
        <ListRow
          Icon={IconCheck}
          title={t('Select these entries')}
          onClick={() => {
            useUI.getState().set({ selection: entries.map((l) => l.id) })
            close()
          }}
        />
        <ListRow
          Icon={IconCopy}
          title={t('Copy hour')}
          onClick={() => {
            close()
            openTarget({ ids: entries.map((l) => l.id), mode: 'copy', label })
          }}
        />
        <ListRow
          Icon={IconMove}
          title={t('Move hour')}
          onClick={() => {
            close()
            openTarget({ ids: entries.map((l) => l.id), mode: 'move', label })
          }}
        />
        <ListRow
          Icon={IconTrash}
          title={t('Delete entries')}
          onClick={() => {
            undoable(t('{name} deleted', { name: tn(entries.length, '{n} entry', '{n} entries') }), () => deleteFoodLogs(entries.map((l) => l.id)))
            close()
          }}
        />
      </div>
    </Sheet>
  )
}

/** Day actions ("Edit Day"): copy / paste / move to another day / clear. */
export function DaySheet() {
  const open = useUI((s) => s.sheet === 'day')
  const date = useUI((s) => s.selectedDate)
  const logs = useDayLogs(date)
  const showAll = useStore((s) => !!s.settings.showAllHours)
  const { deleteFoodLogs } = useStore.getState()
  const { openSheet, openTarget } = useUI.getState()
  const close = () => openSheet(null)
  const sum = sumNutrients(logs)

  return (
    <Sheet open={open} onClose={close} title={t('Edit Day')} size="auto">
      <div className="divide-y divide-line py-2">
        <p className="px-4 pb-2 text-center text-label text-muted">
          {formatDayLabel(date, todayISO())} · {tn(logs.length, '{n} entry', '{n} entries')} · {fmtE(sum.calories)} {eu()}
        </p>
        {logs.length > 0 && (
          <ListRow
            Icon={IconCopy}
            title={t('Copy day to …')}
            onClick={() => {
              close()
              openTarget({
                ids: logs.map((l) => l.id),
                mode: 'copy',
                label: `${formatDayLabel(date, todayISO())} · ${tn(logs.length, '{n} entry', '{n} entries')}`,
              })
            }}
          />
        )}
        <ListRow
          Icon={IconCalendar}
          title={showAll ? t('Fold empty hours') : t('Show all hours')}
          onClick={() => {
            useStore.getState().updateSettings({ showAllHours: !showAll })
            close()
          }}
        />
        <ListRow
          Icon={IconCheck}
          title={t('Select entries')}
          onClick={() => {
            useUI.getState().set({ selection: [] })
            close()
          }}
        />
        <ListRow
          Icon={IconCheck}
          title={t('Select all entries')}
          value={String(logs.length)}
          onClick={() => {
            useUI.getState().set({ selection: logs.map((l) => l.id) })
            close()
          }}
        />
        <ListRow
          Icon={IconTrash}
          title={t('Delete all entries')}
          onClick={() => {
            if (!logs.length) return
            undoable(t('{name} deleted', { name: tn(logs.length, '{n} entry', '{n} entries') }), () => deleteFoodLogs(logs.map((l) => l.id)))
            close()
          }}
        />
      </div>
    </Sheet>
  )
}

/**
 * Entry without a catalog food (quick entry, import): name and values, day and hour as a draft, the entry menu, and
 * "Save" ([C-02]). Entries of a catalog food are edited on their food page in the logger instead.
 */
export function EntrySheet() {
  const id = useUI((s) => s.editEntryId)
  const entry = useStore((s) => (id ? s.foodLogs.find((l) => l.id === id) : undefined))
  const { set } = useUI.getState()
  const [when, setWhen] = useState<{ date: ISODate; hour: number } | null>(null)
  const [confirm, setConfirm] = useState(false)
  // biome-ignore lint/correctness/useExhaustiveDependencies: start the draft once per opened entry
  useEffect(() => {
    setWhen(entry ? { date: entry.date, hour: Number((entry.time ?? '12:00').slice(0, 2)) } : null)
  }, [id])
  const close = () => set({ editEntryId: null })
  if (!entry || !when) return null
  const hour = Number((entry.time ?? '12:00').slice(0, 2))
  const changed = when.date !== entry.date || when.hour !== hour
  const save = () => {
    close()
    if (!changed) return
    useUI.getState().selectDate(when.date)
    undoableLog(t('Saved'), when.hour, () => useStore.getState().moveFoodLogs([entry.id], when.date, hourToTime(when.hour)), [entry.id])
  }

  return (
    <Sheet
      open
      onClose={close}
      title={t('Entry')}
      size="auto"
      right={<TimeChip date={when.date} hour={when.hour} onChange={(d, h) => setWhen({ date: d, hour: h })} />}
      beforeClose={() => {
        if (!changed) return true
        setConfirm(true)
        return false
      }}
      footer={
        <div className="px-4 py-3">
          <button className="btn btn-primary w-full" onClick={save}>
            {t('Save')}
          </button>
        </div>
      }
    >
      <div className="flex items-center gap-2 px-4 pb-4 pt-1">
        <div className="min-w-0 flex-1">
          <div className="truncate text-section font-semibold">{entry.foodName}</div>
          <div className="text-label text-muted tabular-nums">
            {fmtE(entry.calories)} {eu()} · {fmt0(entry.protein)} {t('P')} · {fmt0(entry.fat)} {t('F')} · {fmt0(entry.carbs)} {t('C')}
          </div>
        </div>
        <Menu label={t('More actions')} items={entryMenu(entry, close)} />
      </div>
      <ConfirmSheet
        open={confirm}
        title={t('Discard changes?')}
        confirmLabel={t('Discard')}
        cancelLabel={t('Keep editing')}
        safe="cancel"
        onCancel={() => setConfirm(false)}
        onConfirm={() => {
          setConfirm(false)
          close()
        }}
      />
    </Sheet>
  )
}
