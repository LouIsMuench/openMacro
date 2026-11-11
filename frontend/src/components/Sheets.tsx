import { useEffect, useMemo, useRef, useState, type ComponentType, type ReactNode, type SVGProps } from 'react'
import { addDays, todayISO } from '../lib/dates'
import { entryGrams, formatEntryAmount, GRAMS, hourToTime, isGramEditable, portionsFor, sumNutrients } from '../lib/foodLog'
import { defaultMealName, mealFromEntries } from '../lib/meals'
import type { Portion } from '../lib/types'
import { AmountInput } from './drawer/Plate'
import { eu, fmt0, fmtE, formatDate, formatDayLabel, kg1, parseNum, signed, fmtW, fromW, isImperial, toW, wu, readingsText } from '../lib/format'
import { previewTrend } from '../lib/preview'
import { lastWeighIn } from '../lib/nextActions'
import { useDayLogs } from '../store/selectors'
import { undoable } from '../store/undo'
import { newId, useStore } from '../store/useStore'
import { defaultLogHour, useUI } from '../store/useUI'
import {
  IconBarcode,
  IconBurger,
  IconCalendar,
  IconChef,
  IconChevron,
  IconCopy,
  IconEditDay,
  IconMove,
  IconPaste,
  IconRocket,
  IconScale,
  IconSearch,
  IconTrash,
  IconCheck,
} from './icons'
import { Sheet } from './Sheet'
import { t, tn } from '../i18n'

type Icon = ComponentType<SVGProps<SVGSVGElement>>

function RoundAction({ Icon, label, onClick }: { Icon: Icon; label: string; onClick(): void }) {
  return (
    <button onClick={onClick} className="flex flex-col items-center gap-1.5 text-body">
      <span className="grid h-14 w-14 place-items-center rounded-full bg-surface-2 active:bg-surface-3">
        <Icon />
      </span>
      {label}
    </button>
  )
}

function ListRow({ Icon, label, onClick, hint }: { Icon: Icon; label: string; onClick(): void; hint?: ReactNode }) {
  return (
    <button onClick={onClick} className="flex w-full items-center gap-4 border-b border-line py-4 text-left last:border-0 active:bg-surface-2">
      <Icon width={24} height={24} />
      <span className="flex-1 text-body">{label}</span>
      {hint && <span className="text-label text-muted">{hint}</span>}
      <IconChevron width={20} height={20} className="text-muted" />
    </button>
  )
}

/** "+" → Shortcuts: quick entry points, mirroring the quick-action bar on the food log. */
export function ShortcutsSheet() {
  const open = useUI((s) => s.sheet === 'shortcuts')
  const { openSheet, openDrawer, setView } = useUI.getState()
  const close = () => openSheet(null)
  // Logging from another tab targets today unless the user is looking at a specific day in the food log.
  const log = (tab: Parameters<typeof openDrawer>[1]) => {
    if (useUI.getState().view !== 'foodlog') useUI.getState().selectDate(todayISO())
    setView('foodlog')
    openDrawer(defaultLogHour(), tab)
  }
  return (
    <Sheet open={open} onClose={close} title={t('Shortcuts')} size="auto">
      <div className="grid grid-cols-4 gap-2 px-4 py-5">
        <RoundAction Icon={IconChef} label={t('Recipes')} onClick={() => log('recipes')} />
        <RoundAction Icon={IconBarcode} label={t('Barcode')} onClick={() => log('scan')} />
        <RoundAction Icon={IconScale} label={t('Weight')} onClick={() => useUI.getState().openWeight()} />
        <RoundAction Icon={IconSearch} label={t('Search')} onClick={() => log('search')} />
      </div>
      <div className="px-5 pb-4">
        <ListRow Icon={IconBurger} label={t('Your Foods')} onClick={() => log('search')} />
        <ListRow Icon={IconRocket} label={t('Quick Add')} onClick={() => log('quick')} />
        <ListRow Icon={IconChef} label={t('New Recipe')} onClick={() => log('newRecipe')} />
        <ListRow
          Icon={IconEditDay}
          label={t('Edit Day')}
          onClick={() => {
            setView('foodlog')
            openSheet('day')
          }}
        />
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
                <input
                  className="w-32 bg-transparent text-center text-hero font-semibold tabular-nums outline-none placeholder:text-muted/60"
                  inputMode="decimal"
                  placeholder={last ? fmtW(last.kg) : '–'}
                  value={w}
                  onChange={(e) => setW(e.target.value)}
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
            <input
              className="w-full bg-transparent text-value font-semibold tabular-nums outline-none"
              inputMode="decimal"
              placeholder="–"
              value={fat}
              onChange={(e) => setFat(e.target.value)}
            />
          </label>
          <label className="block rounded-card bg-surface-2 p-4">
            <span className="text-label text-muted">
              {t('Steps')}
              {day?.sources?.steps === 'health' ? ` · ${t('Health Connect')}` : ''}
            </span>
            <input
              className="w-full bg-transparent text-value font-semibold tabular-nums outline-none"
              inputMode="numeric"
              placeholder="–"
              value={steps}
              onChange={(e) => setSteps(e.target.value)}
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
  const { openSheet, setClipboard, showToast } = useUI.getState()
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
      <div className="px-5 py-3">
        <p className="pb-2 text-center text-label text-muted">
          {formatDayLabel(date, todayISO())} · {tn(entries.length, '{n} entry', '{n} entries')} · {fmtE(sum.calories)} {eu()}
        </p>
        {name == null ? (
          <ListRow Icon={IconBurger} label={t('Save as meal')} onClick={() => setName(defaultMealName(hour))} />
        ) : (
          <form
            className="flex gap-2 border-b border-line py-3"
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
          label={t('Select these entries')}
          onClick={() => {
            useUI.getState().set({ selection: entries.map((l) => l.id) })
            close()
          }}
        />
        <ListRow
          Icon={IconCopy}
          label={t('Copy hour')}
          onClick={() => {
            setClipboard({ ids: entries.map((l) => l.id), mode: 'copy', label })
            showToast(t('Copied – paste at another hour or day'))
            close()
          }}
        />
        <ListRow
          Icon={IconMove}
          label={t('Move hour')}
          onClick={() => {
            setClipboard({ ids: entries.map((l) => l.id), mode: 'move', label })
            showToast(t('Pick the target hour or day'))
            close()
          }}
        />
        <ListRow
          Icon={IconTrash}
          label={t('Delete entries')}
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
  const clipboard = useUI((s) => s.clipboard)
  const logs = useDayLogs(date)
  const showAll = useStore((s) => !!s.settings.showAllHours)
  const { copyFoodLogs, moveFoodLogs, deleteFoodLogs } = useStore.getState()
  const { openSheet, setClipboard, showToast } = useUI.getState()
  const close = () => openSheet(null)
  const sum = sumNutrients(logs)

  return (
    <Sheet open={open} onClose={close} title={t('Edit Day')} size="auto">
      <div className="px-5 py-3">
        <p className="pb-2 text-center text-label text-muted">
          {formatDayLabel(date, todayISO())} · {tn(logs.length, '{n} entry', '{n} entries')} · {fmtE(sum.calories)} {eu()}
        </p>
        <ListRow
          Icon={IconCopy}
          label={t('Copy day')}
          onClick={() => {
            setClipboard({ ids: logs.map((l) => l.id), mode: 'copy', label: `${formatDayLabel(date, todayISO())} (${logs.length})` })
            showToast(t('Day copied – pick another day and paste'))
            close()
          }}
        />
        {clipboard && (
          <ListRow
            Icon={IconPaste}
            label={clipboard.mode === 'move' ? t('Move here') : t('Paste (same times)')}
            hint={clipboard.label}
            onClick={() => {
              const { ids, mode } = clipboard
              undoable(mode === 'move' ? t('Moved here') : t('Pasted'), () => (mode === 'move' ? moveFoodLogs(ids, date) : copyFoodLogs(ids, date)))
              setClipboard(null)
              close()
            }}
          />
        )}
        <ListRow
          Icon={IconCalendar}
          label={showAll ? t('Fold empty hours') : t('Show all hours')}
          onClick={() => {
            useStore.getState().updateSettings({ showAllHours: !showAll })
            close()
          }}
        />
        <ListRow
          Icon={IconCheck}
          label={t('Select entries')}
          onClick={() => {
            useUI.getState().set({ selection: [] })
            close()
          }}
        />
        <ListRow
          Icon={IconCheck}
          label={t('Select all entries')}
          hint={String(logs.length)}
          onClick={() => {
            useUI.getState().set({ selection: logs.map((l) => l.id) })
            close()
          }}
        />
        <ListRow
          Icon={IconMove}
          label={t('Copy to tomorrow')}
          onClick={() => {
            undoable(t('Copied to the next day'), () =>
              copyFoodLogs(
                logs.map((l) => l.id),
                addDays(date, 1),
              ),
            )
            close()
          }}
        />
        <ListRow
          Icon={IconTrash}
          label={t('Delete all entries')}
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

/** Edit a timeline entry: amount, time, copy/move/delete. */
export function EntrySheet() {
  const id = useUI((s) => s.editEntryId)
  const entry = useStore((s) => (id ? s.foodLogs.find((l) => l.id === id) : undefined))
  const food = useStore((s) => (entry ? (s.foods.find((f) => f.id === entry.foodId) ?? s.foods.find((f) => f.name === entry.foodName)) : undefined))
  const { setFoodLogPortion, moveFoodLogs, deleteFoodLogs } = useStore.getState()
  const { set, setClipboard, showToast } = useUI.getState()
  const [qty, setQty] = useState('')
  const [portion, setPortion] = useState<Portion>(GRAMS)
  const close = () => set({ editEntryId: null })
  const amount = entry ? entryGrams(entry) : null

  // biome-ignore lint/correctness/useExhaustiveDependencies: fill the form once per opened entry, not on every data change
  useEffect(() => {
    if (!entry) return
    setQty(String(entry.servingQty ?? amount ?? ''))
    setPortion({ label: entry.servingSize ?? 'g', grams: entry.servingWeightG ?? 1 })
  }, [id])

  if (!entry) return null
  const editable = isGramEditable(entry)
  const hour = Number((entry.time ?? '12:00').slice(0, 2))
  // Units: the food's own (catalog) plus the one this entry currently uses.
  const current: Portion = { label: entry.servingSize ?? 'g', grams: entry.servingWeightG ?? 1 }
  const unitSource = { portions: [current, ...(food ? portionsFor(food) : [])], defaultServing: undefined }

  return (
    <Sheet open onClose={close} title={t('Entry')} size="auto">
      <div className="space-y-4 p-5">
        <div>
          <div className="text-section font-semibold">{entry.foodName}</div>
          <div className="text-label text-muted tabular-nums">
            {fmtE(entry.calories)} {eu()} ·{' '}
            <span className="text-protein">
              {fmt0(entry.protein)}
              {t('P')}
            </span>{' '}
            <span className="text-fat">
              {fmt0(entry.fat)}
              {t('F')}
            </span>{' '}
            <span className="text-carbs">
              {fmt0(entry.carbs)}
              {t('C')}
            </span>
            {editable ? ` · ${formatEntryAmount(entry)}` : ''}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          {editable && (
            <div className="rounded-card bg-surface-2 p-3">
              <span className="text-label text-muted">{t('Amount')}</span>
              <div className="mt-1">
                <AmountInput
                  food={unitSource}
                  amount={qty}
                  portion={portion}
                  label={entry.foodName}
                  ops
                  onChange={(a, p) => {
                    setQty(a)
                    setPortion(p)
                  }}
                />
              </div>
            </div>
          )}
          <label className="block rounded-card bg-surface-2 p-3">
            <span className="text-label text-muted">{t('Time')}</span>
            <select
              className="w-full bg-transparent text-value font-semibold tabular-nums outline-none"
              value={hour}
              onChange={(e) => moveFoodLogs([entry.id], entry.date, hourToTime(Number(e.target.value)))}
            >
              {Array.from({ length: 24 }, (_, h) => (
                <option key={h} value={h} className="bg-surface">
                  {hourToTime(h)}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <button
            className="btn flex-col !gap-1 text-label"
            onClick={() => {
              setClipboard({ ids: [entry.id], mode: 'copy', label: entry.foodName })
              showToast(t('Copied – paste at an hour'))
              close()
            }}
          >
            <IconCopy width={20} height={20} />
            {t('Copy')}
          </button>
          <button
            className="btn flex-col !gap-1 text-label"
            onClick={() => {
              setClipboard({ ids: [entry.id], mode: 'move', label: entry.foodName })
              showToast(t('Pick the target hour or day'))
              close()
            }}
          >
            <IconMove width={20} height={20} />
            {t('Move')}
          </button>
          <button
            className="btn flex-col !gap-1 text-label"
            onClick={() => {
              undoable(t('{name} deleted', { name: entry.foodName }), () => deleteFoodLogs([entry.id]))
              close()
            }}
          >
            <IconTrash width={20} height={20} />
            {t('Delete')}
          </button>
        </div>
        {editable && (
          <button
            className="btn btn-primary w-full !py-3 text-body"
            onClick={() => {
              const q = parseNum(qty)
              if (q && q > 0 && (q !== entry.servingQty || portion.label !== current.label || portion.grams !== current.grams)) {
                setFoodLogPortion(entry.id, q, portion)
              }
              close()
            }}
          >
            {t('Save')}
          </button>
        )}
      </div>
    </Sheet>
  )
}
