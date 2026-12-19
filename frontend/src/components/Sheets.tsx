import { useEffect, useMemo, useRef, useState } from 'react'
import { todayISO } from '../lib/dates'
import { entryGrams, hourOf, hourToTime, sumNutrients } from '../lib/foodLog'
import { defaultMealName, mealFromEntries } from '../lib/meals'
import type { ISODate } from '../lib/types'
import { MIN_VALID_STEPS, sanitizeSteps } from '../lib/cleaning'
import { DiscardSheet } from './ConfirmSheet'
import { TimeChip } from './drawer/TimeChip'
import { entryMenu } from './entryMenu'
import { saveEntryAsFood } from './drawer/foodActions'
import { Menu } from './ui/Menu'
import { eu, fmtE, formatDate, formatDayLabel, kg1, parseNum, signed, fmtW, fromW, isImperial, toW, wu, readingsText } from '../lib/format'
import { previewTrend } from '../lib/preview'
import { lastWeighIn } from '../lib/nextActions'
import { useDayLogs } from '../store/selectors'
import { undoable, undoableLog } from '../store/undo'
import { newId, useStore } from '../store/useStore'
import { useUI, type QuickValues } from '../store/useUI'
import { QuickAdd } from './drawer/QuickAdd'
import { IconBarcode, IconBolt, IconBox, IconBurger, IconCalendar, IconChevron, IconCopy, IconMove, IconScale, IconTrash, IconCheck } from './icons'
import { Sheet } from './Sheet'
import { IconButton } from './ui/IconButton'
import { ListRow } from './ui/ListRow'
import { MacroLine } from './ui/MacroLine'
import { NameForm } from './ui/NameForm'
import { Notice } from './ui/Notice'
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
  const focus = useUI((s) => s.weightFocus)
  useEffect(() => {
    if (open) setDate(presetDate ?? todayISO())
  }, [open, presetDate])
  const day = useStore((s) => s.days[date])
  const { logDay } = useStore.getState()
  const { openSheet } = useUI.getState()
  const [w, setW] = useState('')
  const [steps, setSteps] = useState('')
  const [fat, setFat] = useState('')
  const [more, setMore] = useState(false)
  const days = useStore((s) => s.days)
  // Until there are a few weigh-ins, one sentence on why the trend matters (instead of the old intro cards).
  const weighIns = useMemo(() => Object.values(days).filter((d) => d.scaleWeight != null).length, [days])
  // The last weigh-in before this day: the field starts with it (selected, so typing replaces it) ([W-01]).
  const last = useMemo(() => lastWeighIn(days, date, 60), [days, date])
  // The field holds the weight in the chosen unit (kg or lb); everything else works in kg.
  const typed = parseNum(w)
  const typedKg = typed == null ? null : fromW(typed)
  const kgNow = typedKg != null && typedKg >= 20 ? typedKg : null
  const nudge = (delta: number) => {
    const base = kgNow != null ? typed : toW(last?.kg)
    if (base == null) return
    setW(kg1(Math.round((base + delta) * 10) / 10))
  }
  // What the field showed when the sheet opened and the exact kg behind it: saving it unchanged keeps the stored kg
  // exactly (a lb value rounded to one decimal would otherwise move it by a few grams).
  const shown = useRef<{ text: string; kg: number | null }>({ text: '', kg: null })
  const [prefilled, setPrefilled] = useState(false)
  const startDate = useStore((s) => s.startDate)
  const initialTrendWeight = useStore((s) => s.initialTrendWeight)
  // Recomputed when the data changes too (e.g. a Health Connect sync while the sheet is open).
  const preview = useMemo(() => {
    if (kgNow == null) return null
    const { before, after } = previewTrend({ days, startDate, initialTrendWeight }, date, kgNow, todayISO())
    return after == null ? null : { after, change: before == null ? null : after - before }
  }, [kgNow, date, days, startDate, initialTrendWeight])

  // biome-ignore lint/correctness/useExhaustiveDependencies: fill the form when it opens or the day's values change
  useEffect(() => {
    if (!open) return
    const own = day?.scaleWeight
    // Opened for steps: the weight is not suggested (saving steps must not log a weigh-in by itself).
    const suggest = own == null && focus !== 'steps' ? last?.kg : undefined
    const kg = own ?? suggest ?? null
    const text = kg != null ? kg1(toW(kg)) : ''
    shown.current = { text, kg }
    setPrefilled(own == null && suggest != null)
    setW(text)
    setSteps(day?.steps != null ? String(day.steps) : '')
    setFat(day?.fatPercent != null ? String(day.fatPercent) : '')
    setMore(focus === 'steps' || day?.steps != null || day?.fatPercent != null)
  }, [open, day?.scaleWeight, day?.steps, day?.fatPercent, focus])

  // Extra values: explained at the field instead of silently dropped ([W-02]).
  const st = parseNum(steps)
  const f = parseNum(fat)
  const stepsHint = st != null && st > 0 && st < MIN_VALID_STEPS ? t('Below 1,000 steps counts as not recorded.') : null
  const fatHint =
    f == null || f === 0
      ? null
      : f < 1 || f >= 70
        ? t('Enter a value between 1 and 69 %.')
        : kgNow == null
          ? t('Body fat needs a weight on the same day.')
          : null
  const validSteps = sanitizeSteps(st)
  const stepsOk = validSteps != null
  const scaleWeight = w === shown.current.text && shown.current.kg != null ? shown.current.kg : kgNow != null ? Math.round(kgNow * 100) / 100 : null
  const canSave = scaleWeight != null || stepsOk

  const save = () => {
    if (!canSave) return
    const patch: Parameters<typeof logDay>[1] = {
      ...(scaleWeight != null ? { scaleWeight } : {}),
      // Body fat belongs to a weigh-in (same as the data manager).
      ...(scaleWeight != null ? { fatPercent: f != null && !fatHint && f > 0 ? Math.round(f * 10) / 10 : null } : {}),
      steps: validSteps != null ? Math.round(validSteps) : null,
    }
    const message =
      scaleWeight != null
        ? preview
          ? t('Weight {kg} {wu} · trend {trend} {wu}', { kg: fmtW(scaleWeight), trend: fmtW(preview.after) })
          : t('Weight {kg} {wu} saved', { kg: fmtW(scaleWeight) })
        : t('Saved')
    undoable(message, () => logDay(date, patch))
    openSheet(null)
  }
  // Removes the weigh-in of this day (scale weight and body fat); steps stay.
  const remove = () => {
    undoable(t('Weigh-in deleted'), () => logDay(date, { scaleWeight: null, fatPercent: null }))
    openSheet(null)
  }
  const fieldLabel = 'mb-1 block text-label text-muted'

  return (
    <Sheet
      open={open}
      onClose={() => openSheet(null)}
      title={t('Weight')}
      size="auto"
      footer={
        <div className="space-y-2 px-4 py-3">
          <button type="submit" form="weight-form" className="btn btn-primary w-full" disabled={!canSave}>
            {scaleWeight != null ? t('Save {kg} {wu}', { kg: fmtW(scaleWeight) }) : t('Save')}
          </button>
          {!canSave && <p className="text-center text-label text-muted">{t('Enter a weight to save.')}</p>}
        </div>
      }
    >
      {weighIns < 3 && (
        <div className="px-4 pt-1">
          <Notice>{t('Your scale weight jumps around. The trend smooths it – that is the number to watch.')}</Notice>
        </div>
      )}
      <form
        id="weight-form"
        className="space-y-4 px-4 pb-4 pt-1"
        onSubmit={(e) => {
          e.preventDefault()
          save()
        }}
      >
        <div className="relative flex justify-center">
          <button
            type="button"
            className="flex min-h-11 items-center gap-1.5 rounded-full bg-surface-2 px-4 text-body font-medium"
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
            {/* On the surface-2 card the step buttons take the next surface, so they stay visible. */}
            <IconButton label={t('0.1 {wu} less')} onClick={() => nudge(-0.1)} className="!bg-surface-3 text-value">
              −
            </IconButton>
            <label className="flex min-w-0 flex-1 flex-col items-center">
              <span className="text-label text-muted">{t('Scale weight')}</span>
              <span className="flex items-baseline gap-1">
                <NumInput
                  unit={wu()}
                  className="h-11 w-32 bg-transparent text-center text-hero tabular-nums outline-none"
                  placeholder={t('e.g. {n}', { n: isImperial() ? 175 : 80 })}
                  value={w}
                  onChange={(v) => setW(v)}
                  onFocus={(e) => e.target.select()}
                  aria-label={t('Scale weight')}
                  autoFocus={focus !== 'steps'}
                />
                <span className="text-body text-muted">{wu()}</span>
              </span>
            </label>
            <IconButton label={t('0.1 {wu} more')} onClick={() => nudge(0.1)} className="!bg-surface-3 text-value">
              +
            </IconButton>
          </div>
          {prefilled && last && w === shown.current.text && (
            <p className="mt-2 text-center text-label text-muted" data-testid="weight-last">
              {t('Last value: {day}', { day: formatDayLabel(last.date, today) })}
            </p>
          )}
          {preview && (
            <p className="mt-1 text-center text-label text-muted" data-testid="weight-hint">
              {t('Trend afterwards {kg} {wu} · {change} {wu}', {
                kg: fmtW(preview.after),
                change: preview.change == null ? '–' : signed(Math.round(toW(preview.change)! * 10) / 10, kg1),
              })}
            </p>
          )}
          {day?.weighIns && day.weighIns.length > 1 && (
            <p className="mt-1 text-center text-label text-muted tabular-nums" data-testid="weight-readings">
              {t('Readings: {list}', { list: readingsText(day.weighIns) })}
            </p>
          )}
        </div>
        <button type="button" className="flex min-h-11 w-full items-center justify-between text-body" aria-expanded={more} onClick={() => setMore((m) => !m)}>
          {t('More values')}
          <IconChevron width={20} height={20} className={`text-muted transition-transform ${more ? '-rotate-90' : 'rotate-90'}`} aria-hidden />
        </button>
        {more && (
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className={fieldLabel}>{t('Body fat (%)')}</span>
              <NumInput label={t('Body fat (%)')} className="field tabular-nums" placeholder="–" unit="%" value={fat} onChange={(v) => setFat(v)} />
              {fatHint && (
                <span className="mt-1 block text-label" role="status">
                  {fatHint}
                </span>
              )}
            </label>
            <label className="block">
              <span className={fieldLabel}>
                {t('Steps')}
                {day?.sources?.steps === 'health' ? ` · ${t('Health Connect')}` : ''}
              </span>
              <NumInput
                label={t('Steps')}
                className="field tabular-nums"
                integer
                placeholder="–"
                value={steps}
                onChange={(v) => setSteps(v)}
                autoFocus={focus === 'steps'}
              />
              {stepsHint && (
                <span className="mt-1 block text-label" role="status">
                  {stepsHint}
                </span>
              )}
            </label>
          </div>
        )}
        {day?.scaleWeight != null && (
          <button type="button" className="btn w-full" onClick={remove}>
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
  const entries = logs.filter((l) => hourOf(l.time) === hour)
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
    undoable(
      `${t('Meal “{name}” saved', { name: meal.name })}${skipped.length ? ` (${tn(skipped.length, '{n} quick add left out', '{n} quick adds left out')})` : ''}`,
      () => saveMeal(meal),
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
          <NameForm className="px-4 py-3" value={name} onChange={setName} onSubmit={save} />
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

/** Day actions ("Edit Day"): copy or move the day to one or several days ("Where to?"), select, clear. */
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
        {logs.length > 0 &&
          (['copy', 'move'] as const).map((mode) => (
            <ListRow
              key={mode}
              Icon={mode === 'copy' ? IconCopy : IconMove}
              title={mode === 'copy' ? t('Copy day to …') : t('Move day to …')}
              onClick={() => {
                close()
                openTarget({
                  ids: logs.map((l) => l.id),
                  mode,
                  label: `${formatDayLabel(date, todayISO())} · ${tn(logs.length, '{n} entry', '{n} entries')}`,
                })
              }}
            />
          ))}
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

const sameValues = (a: QuickValues, b: QuickValues) => a.name === b.name && (['calories', 'protein', 'carbs', 'fat'] as const).every((k) => a[k] === b[k])

/**
 * Entry without a catalog food: day and hour as a draft, the entry menu and "Save" ([C-02]). A quick entry also gets
 * its values in the quick-entry form (with × and ÷ like every amount); imports keep theirs. Entries of a catalog food are
 * edited on their food page in the logger instead.
 */
export function EntrySheet() {
  const id = useUI((s) => s.editEntryId)
  const entry = useStore((s) => (id ? s.foodLogs.find((l) => l.id === id) : undefined))
  const { set } = useUI.getState()
  const [when, setWhen] = useState<{ date: ISODate; hour: number } | null>(null)
  const [values, setValues] = useState<QuickValues | null>(null)
  // What the form reported first for this entry. Comparing against the stored entry instead would call rounding in
  // the form (kcal to whole kJ, "from macros") a change the user never made.
  const opened = useRef<QuickValues | null>(null)
  const [confirm, setConfirm] = useState(false)
  // biome-ignore lint/correctness/useExhaustiveDependencies: start the draft once per opened entry
  useEffect(() => {
    setWhen(entry ? { date: entry.date, hour: hourOf(entry.time) } : null)
    setValues(null)
    opened.current = null
  }, [id])
  const takeValues = (v: QuickValues) => {
    opened.current ??= v
    setValues(v)
  }
  const close = () => set({ editEntryId: null })
  if (!entry || !when) return null
  const hour = hourOf(entry.time)
  const name = values ? values.name.trim() || entry.foodName : entry.foodName
  const movedTo = when.date !== entry.date || when.hour !== hour
  // The form edits exactly four numbers, so it is only offered where the entry has no others: a quick entry.
  // An import carries a weight, micronutrients, fibre or alcohol, which no factor here could keep in step.
  const editable =
    entryGrams(entry) == null &&
    !Object.keys(entry.micros ?? {}).length &&
    entry.fiber == null &&
    entry.alcohol == null &&
    !entry.servingSize &&
    !entry.servingQty
  const edited = !!values && !!opened.current && !sameValues(values, opened.current)
  const changed = movedTo || edited
  const save = () => {
    close()
    if (!changed) return
    useUI.getState().selectDate(when.date)
    const { setFoodLogValues, moveFoodLogs } = useStore.getState()
    undoableLog(
      t('Saved'),
      when.hour,
      () => {
        if (edited && values) setFoodLogValues(entry.id, values)
        if (movedTo) moveFoodLogs([entry.id], when.date, hourToTime(when.hour))
      },
      [entry.id],
    )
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
      <div className="flex items-center gap-2 px-4 pb-1 pt-1">
        <div className="min-w-0 flex-1">
          <div className="truncate text-section font-semibold">{name}</div>
          <MacroLine className="block text-label text-muted tabular-nums" values={values ?? entry} />
        </div>
        <Menu
          label={t('More actions')}
          items={[
            ...entryMenu(entry, close),
            {
              Icon: IconBox,
              label: t('Save as a food'),
              onClick: () => {
                close()
                saveEntryAsFood(entry)
              },
            },
          ]}
        />
      </div>
      {editable && (
        <QuickAdd
          key={entry.id}
          initial={{
            name: entry.foodName,
            calories: entry.calories ?? 0,
            protein: entry.protein ?? 0,
            carbs: entry.carbs ?? 0,
            fat: entry.fat ?? 0,
          }}
          onValues={takeValues}
        />
      )}
      <DiscardSheet open={confirm} onClose={() => setConfirm(false)} onDiscard={close} />
    </Sheet>
  )
}
