import { useEffect, useMemo, useState, useRef } from 'react'
import { IconChevron, IconPlus } from '../components/icons'
import { ListRow } from '../components/ui/ListRow'
import { MonthList } from '../components/MonthList'
import { Sheet } from '../components/Sheet'
import { completionChoice, listNutritionDays, listWeighIns, nutritionStatus, type CompletionChoice, type NutritionStatus } from '../lib/dataManager'
import { todayISO } from '../lib/dates'
import { eu, fmt0, fmt1, fmtE, formatDate, fromEnergy, parseNum, roundE, fmtW1, fromW, isImperial, kg1, toW, wu } from '../lib/format'
import { undoable } from '../store/undo'
import { useStore } from '../store/useStore'
import { useUI } from '../store/useUI'
import { Screen } from './metrics/shared'
import { Segmented } from '../components/Segmented'
import { t, tn, type TKey } from '../i18n'
import { NumInput } from '../components/Numpad'

// ---------------------------------------------------------------- scale weight

export function WeighInsManager() {
  const days = useStore((s) => s.days)
  const set = useUI((s) => s.set)
  const rows = useMemo(() => listWeighIns(days), [days])
  return (
    <Screen title={t('Scale Weight')}>
      <div className="mx-4 mb-4 flex items-center justify-between">
        <span className="text-label text-muted">{tn(rows.length, '{n} weigh-in', '{n} weigh-ins')}</span>
        <button className="flex min-h-11 items-center gap-1.5 rounded-full bg-surface-2 px-3.5 py-2 text-body" onClick={() => set({ editWeighIn: 'new' })}>
          <IconPlus width={16} height={16} />
          {t('Add weigh-in')}
        </button>
      </div>
      <MonthList
        rows={rows}
        empty={t('No weigh-ins yet.')}
        render={(r) => (
          <ListRow
            key={r.date}
            onClick={() => set({ editWeighIn: r.date })}
            title={<span className="tabular-nums">{`${fmtW1(r.kg)} ${wu()}`}</span>}
            subtitle={`${formatDate(r.date, 'weekdayYear')}${days[r.date]?.sources?.scaleWeight != null ? ` · ${t('imported')}` : ''}`}
            value={r.fatPercent != null ? t('{n} % body fat', { n: fmt1(r.fatPercent) }) : undefined}
          />
        )}
      />
    </Screen>
  )
}

export function WeighInSheet() {
  const target = useUI((s) => s.editWeighIn)
  const days = useStore((s) => s.days)
  const { setWeighIn } = useStore.getState()
  const { set } = useUI.getState()
  const isNew = target === 'new'
  const [date, setDate] = useState(todayISO())
  // The weight field is in the chosen unit (kg or lb); saved unchanged, the stored kg stays exact.
  const [kg, setKg] = useState('')
  const shownKg = useRef('')
  const [fat, setFat] = useState('')
  const close = () => set({ editWeighIn: null })

  // biome-ignore lint/correctness/useExhaustiveDependencies: fill the form once when the sheet opens
  useEffect(() => {
    if (!target) return
    const d = isNew ? todayISO() : target
    const day = days[d]
    setDate(d)
    const text = day?.scaleWeight != null ? (isImperial() ? kg1(toW(day.scaleWeight)) : String(day.scaleWeight)) : ''
    shownKg.current = text
    setKg(text)
    setFat(day?.fatPercent != null ? String(day.fatPercent) : '')
  }, [target])

  if (!target) return null
  const typed = parseNum(kg)
  const kgNum = typed == null ? null : !isNew && kg === shownKg.current && days[target]?.scaleWeight != null ? days[target].scaleWeight : fromW(typed)
  const valid = kgNum != null && kgNum >= 20 && kgNum <= 400 && date <= todayISO()
  const exists = !isNew && days[target]?.scaleWeight != null
  const overwrites = isNew && days[date]?.scaleWeight != null

  return (
    <Sheet open onClose={close} title={isNew ? t('Add Weigh-in') : t('Edit Weigh-in')} size="auto">
      <form
        className="space-y-4 p-5"
        onSubmit={(e) => {
          e.preventDefault()
          if (!valid) return
          const f = parseNum(fat)
          // Undo brings back what was there before, also a weigh-in this one replaced.
          undoable(t('Weigh-in saved'), () => setWeighIn(date, Math.round(kgNum! * 100) / 100, f != null && f > 0 && f < 70 ? Math.round(f * 10) / 10 : null))
          close()
        }}
      >
        {isNew ? (
          <label className="block rounded-card bg-surface-2 p-3">
            <span className="text-label text-muted">{t('Date')}</span>
            <input
              type="date"
              className="w-full bg-transparent text-body outline-none"
              value={date}
              max={todayISO()}
              onChange={(e) => e.target.value && setDate(e.target.value)}
            />
          </label>
        ) : (
          <p className="text-center text-label text-muted">{formatDate(target, 'long')}</p>
        )}
        <div className="grid grid-cols-[1.4fr_1fr] gap-3">
          <label className="block rounded-card bg-surface-2 p-3">
            <span className="text-label text-muted">{t('Weight ({wu})')}</span>
            <NumInput
              label={t('Weight ({wu})')}
              className="w-full bg-transparent text-value font-semibold tabular-nums outline-none"
              value={kg}
              onChange={(v) => setKg(v)}
              autoFocus
              placeholder="–"
            />
          </label>
          <label className="block rounded-card bg-surface-2 p-3">
            <span className="text-label text-muted">{t('Body fat (%)')}</span>
            <NumInput
              label={t('Body fat (%)')}
              className="w-full bg-transparent text-value font-semibold tabular-nums outline-none"
              value={fat}
              onChange={(v) => setFat(v)}
              placeholder="–"
            />
          </label>
        </div>
        {overwrites && (
          <p className="text-label text-muted">
            {t('There is already a weigh-in for this day ({n} {wu}) – it will be replaced.', { n: fmtW1(days[date].scaleWeight) })}
          </p>
        )}
        <button type="submit" className="btn btn-primary w-full !py-3 text-body" disabled={!valid}>
          {t('Save')}
        </button>
        {exists && (
          <button
            type="button"
            className="btn w-full"
            onClick={() => {
              undoable(t('Weigh-in deleted'), () => setWeighIn(target, null))
              close()
            }}
          >
            {t('Delete weigh-in')}
          </button>
        )}
      </form>
    </Sheet>
  )
}

// ---------------------------------------------------------------- nutrition

const STATUS: Record<NutritionStatus, { label: TKey; hint: TKey }> = {
  counted: { label: 'Counted', hint: 'Used for expenditure.' },
  partial: { label: 'Incomplete (auto)', hint: 'Below 800 kcal – ignored as incomplete.' },
  forcedComplete: { label: 'Complete (manual)', hint: 'Marked complete by you.' },
  excluded: { label: 'Excluded', hint: 'Marked incomplete by you.' },
}

const CHOICE: Record<CompletionChoice, TKey> = { auto: 'Automatic', complete: 'Complete', incomplete: 'Incomplete' }

type Filter = 'all' | 'counted' | 'ignored'

export function NutritionManager() {
  const days = useStore((s) => s.days)
  const foodLogs = useStore((s) => s.foodLogs)
  const set = useUI((s) => s.set)
  const [filter, setFilter] = useState<Filter>('all')
  const all = useMemo(() => listNutritionDays({ days, foodLogs }), [days, foodLogs])
  const rows = all.filter((r) => filter === 'all' || (filter === 'counted') === r.counted)
  const counted = all.filter((r) => r.counted).length

  return (
    <Screen title={t('Nutrition Data')}>
      <p className="mx-5 mb-3 text-label text-muted">
        {t('{n} days with nutrition data, {counted} of them counted for expenditure. Tap a day to mark it complete or incomplete.', { n: all.length, counted })}
      </p>
      <div className="mx-4 mb-4">
        <Segmented
          label={t('Filter')}
          stretch
          value={filter}
          onChange={setFilter}
          options={[
            ['all', t('All')],
            ['counted', t('Counted')],
            ['ignored', t('Not counted')],
          ]}
        />
      </div>
      <MonthList
        rows={rows}
        empty={t('No days in this selection.')}
        render={(r) => (
          // Hand-made rather than ListRow: energy, three macros and the status badge must stay on one line (truncated).
          <button
            key={r.date}
            onClick={() => set({ editNutritionDay: r.date })}
            className="flex w-full items-center gap-3 px-4 py-3 text-left active:bg-surface-2"
          >
            <div className="min-w-0 flex-1">
              <div className="truncate text-body font-medium tabular-nums">
                {fmtE(r.calories)} {eu()}{' '}
                <span className="text-label font-normal text-muted">
                  · <span className="text-protein">{fmt0(r.protein)}P</span> <span className="text-fat">{fmt0(r.fat)}F</span>{' '}
                  <span className="text-carbs">{fmt0(r.carbs)}C</span>
                </span>
              </div>
              <div className="truncate text-label text-muted">
                {formatDate(r.date, 'weekdayYear')}
                {r.entries ? ` · ${tn(r.entries, '{n} entry', '{n} entries')}` : ` · ${t('daily total only')}`}
              </div>
            </div>
            <span className={`shrink-0 rounded-full px-2 py-0.5 text-micro ${r.counted ? 'bg-surface-2 text-text' : 'border border-line text-muted'}`}>
              {t(STATUS[r.status].label)}
            </span>
            <IconChevron width={16} height={16} className="shrink-0 text-muted" />
          </button>
        )}
      />
    </Screen>
  )
}

export function NutritionDaySheet() {
  const date = useUI((s) => s.editNutritionDay)
  const day = useStore((s) => (date ? s.days[date] : undefined))
  const entries = useStore((s) => (date ? s.foodLogs.filter((l) => l.date === date).length : 0))
  const { setCompletion, setDayTotals, clearNutrition } = useStore.getState()
  const { set, setView, selectDate } = useUI.getState()
  const [totals, setTotals] = useState({ calories: '', protein: '', fat: '', carbs: '' })
  const close = () => set({ editNutritionDay: null })

  // biome-ignore lint/correctness/useExhaustiveDependencies: fill the form once per opened day
  useEffect(() => {
    if (!day) return
    const s = (v: number | null) => (v == null ? '' : String(Math.round(v * 10) / 10))
    setTotals({ calories: s(day.calories == null ? null : roundE(day.calories)), protein: s(day.protein), fat: s(day.fat), carbs: s(day.carbs) })
  }, [date])

  if (!date || !day) return null
  const choice = completionChoice(day)
  const status = nutritionStatus(day)
  const field = (key: keyof typeof totals, label: string, color = '') => (
    <label className="block rounded-card bg-surface-2 p-2.5">
      <span className={`text-label text-muted ${color}`}>{label}</span>
      <NumInput
        label={label}
        className="w-full bg-transparent text-value font-semibold tabular-nums outline-none"
        value={totals[key]}
        onChange={(v) => setTotals({ ...totals, [key]: v })}
      />
    </label>
  )

  return (
    <Sheet open onClose={close} title={t('Nutrition Day')} size="auto">
      <div className="space-y-4 p-5">
        <div className="text-center">
          <div className="text-label text-muted">{formatDate(date, 'long')}</div>
          <div className="text-value font-semibold tabular-nums">
            {fmtE(day.calories)} {eu()}
          </div>
          <div className="text-label text-muted">{t(STATUS[status].hint)}</div>
        </div>

        <div>
          <div className="mb-1.5 text-body">{t('For expenditure')}</div>
          <Segmented<CompletionChoice>
            label={t('For expenditure')}
            stretch
            value={choice}
            onChange={(k) => undoable(t('For expenditure: {choice}', { choice: t(CHOICE[k]) }), () => setCompletion(date, k))}
            options={(Object.keys(CHOICE) as CompletionChoice[]).map((k) => [k, t(CHOICE[k])] as const)}
          />
          <p className="mt-1.5 text-label text-muted">{t('“Incomplete” is for days with unlogged food – otherwise they skew the expenditure estimate.')}</p>
        </div>

        {entries > 0 ? (
          <button
            className="btn w-full"
            onClick={() => {
              selectDate(date)
              close()
              setView('foodlog')
            }}
          >
            {t('Open in food log ({items})', { items: tn(entries, '{n} entry', '{n} entries') })}
          </button>
        ) : (
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault()
              undoable(t('Daily total saved'), () =>
                setDayTotals(date, {
                  calories: parseNum(totals.calories) == null ? null : Math.round(fromEnergy(parseNum(totals.calories)!)),
                  protein: parseNum(totals.protein),
                  fat: parseNum(totals.fat),
                  carbs: parseNum(totals.carbs),
                }),
              )
              close()
            }}
          >
            <p className="text-label text-muted">{t('This day only has a daily total (e.g. from an import) – you can correct it directly.')}</p>
            <div className="grid grid-cols-4 gap-2">
              {field('calories', eu())}
              {field('protein', t('Protein'), '!text-protein')}
              {field('fat', t('Fat'), '!text-fat')}
              {field('carbs', t('Carbs'), '!text-carbs')}
            </div>
            <button type="submit" className="btn btn-primary w-full !py-3 text-body">
              {t('Save daily total')}
            </button>
          </form>
        )}

        <button
          className="btn w-full"
          onClick={() => {
            undoable(`${t('Nutrition data deleted')}${entries ? ` (${tn(entries, '{n} entry', '{n} entries')})` : ''}`, () => clearNutrition(date))
            close()
          }}
        >
          {t('Delete nutrition data')}
        </button>
      </div>
    </Sheet>
  )
}
