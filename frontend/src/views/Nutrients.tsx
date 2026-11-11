import { locale } from '../i18n'
import { useMemo, useState } from 'react'
import { MiniBars } from '../components/charts'
import { IconChevronLeft, IconChevronRight } from '../components/icons'
import { Sheet } from '../components/Sheet'
import { useBackLayer } from '../components/useBackLayer'
import { addDays, todayISO } from '../lib/dates'
import { logsByDate } from '../lib/foodLog'
import { formatDayLabel } from '../lib/format'
import {
  NUTRIENT_GROUPS,
  NUTRIENTS,
  nutrientByKey,
  nutrientTarget,
  sumNutrient,
  type NutrientDef,
  type NutrientGroup,
  type ResolvedTarget,
  type TargetContext,
} from '../lib/nutrients'
import { useNutrientContext } from '../store/selectors'
import { useStore } from '../store/useStore'
import { useUI } from '../store/useUI'
import { Screen } from './Details'
import { Segmented } from '../components/Segmented'
import { nutrientGroupLabel, nutrientLabel } from '../i18n/nutrients'
import { t, tn } from '../i18n'

export const GROUP_COLOR: Record<NutrientGroup, string> = {
  General: 'var(--color-carbs)',
  Carbohydrates: 'var(--color-carbs)',
  Fats: 'var(--color-fat)',
  Vitamins: 'var(--color-trend)',
  Minerals: 'var(--color-kcal)',
  'Amino Acids': 'var(--color-protein)',
}

/** Amount with sensible precision for its size (3.2 mg · 45 mg · 1,250 mg). */
export function fmtAmount(v: number, unit: string): string {
  const digits = v >= 100 ? 0 : v >= 10 ? 1 : v >= 1 ? 1 : 2
  return `${v.toLocaleString(locale(), { maximumFractionDigits: digits })} ${unit === 'mcg' ? 'µg' : unit}`
}

/** Bar with a marker at the reference value; going over a target is shown neutrally (no red). */
export function TargetBar({ amount, target, color }: { amount: number; target: ResolvedTarget | null; color: string }) {
  // Without a reference value a bar would suggest "almost reached" — show a hint instead.
  if (!target) return <div className="text-micro text-muted">{t('no reference')}</div>
  const scale = Math.max(amount, target.value, 1e-9) * 1.15
  return (
    <div className="relative h-2 rounded-full bg-surface-3">
      <div className="h-full rounded-full" style={{ width: `${Math.min(1, amount / scale) * 100}%`, background: color }} />
      <span className="absolute -top-0.5 h-3 w-0.5 rounded bg-text" style={{ left: `${(target.value / scale) * 100}%` }} />
    </div>
  )
}

function NutrientRow({
  def,
  amount,
  coverage,
  target,
  onClick,
}: {
  def: NutrientDef
  amount: number
  coverage: number
  target: ResolvedTarget | null
  onClick(): void
}) {
  const none = coverage === 0
  return (
    <button onClick={onClick} className="block w-full px-4 py-3 text-left active:bg-surface-2">
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <span className={`text-body ${none ? 'text-muted' : ''}`}>{nutrientLabel(def)}</span>
        <span className="text-body tabular-nums">
          {none ? <span className="text-muted">no data</span> : fmtAmount(amount, def.unit)}
          {target && (
            <span className="text-muted">
              {' '}
              / {target.kind === 'max' ? '≤ ' : ''}
              {fmtAmount(target.value, def.unit)}
            </span>
          )}
        </span>
      </div>
      <TargetBar amount={none ? 0 : amount} target={target} color={GROUP_COLOR[def.group]} />
      {!none && coverage < 0.9 && (
        <div className="mt-1 text-micro text-muted">{t('Known for {n} % of calories – actual amount is likely higher', { n: Math.round(coverage * 100) })}</div>
      )}
    </button>
  )
}

export function NutrientsPage() {
  const selected = useUI((s) => s.selectedDate)
  const foodLogs = useStore((s) => s.foodLogs)
  const referenceSex = useStore((s) => s.settings.referenceSex)
  const updateSettings = useStore((s) => s.updateSettings)
  const { ctx } = useNutrientContext()
  const [date, setDate] = useState(selected)
  const [openKey, setOpenKey] = useState<string | null>(null)
  const today = todayISO()
  const byDate = useMemo(() => logsByDate(foodLogs), [foodLogs])
  const logs = byDate.get(date) ?? []

  return (
    <Screen title={t('Nutrients')}>
      <div className="segmented mx-4 mb-3 flex items-center justify-between rounded-control bg-surface-2 p-0.5">
        <button className="rounded-full p-2" onClick={() => setDate(addDays(date, -1))} aria-label={t('Previous day')}>
          <IconChevronLeft />
        </button>
        <span className="text-body font-medium">
          {formatDayLabel(date, today)} · {tn(logs.length, '{n} entry', '{n} entries')}
        </span>
        <button className="rounded-full p-2" onClick={() => setDate(addDays(date, 1))} aria-label={t('Next day')} disabled={date >= today}>
          <IconChevronRight />
        </button>
      </div>
      <div className="mx-4 mb-4 flex items-center justify-between text-body">
        <span className="text-muted">{t('Reference values for')}</span>
        <Segmented
          label={t('Reference values for')}
          size="sm"
          value={ctx.sex}
          onChange={(s) => updateSettings({ referenceSex: s })}
          options={[
            ['male', t('Men')],
            ['female', t('Women')],
          ]}
        />
      </div>
      {!referenceSex && <p className="mx-5 -mt-2 mb-4 text-label text-muted">{t('Taken from your profile (or the default) – change it here.')}</p>}
      <div className="space-y-5">
        {NUTRIENT_GROUPS.map((g) => (
          <section key={g}>
            <h2 className="mb-2 px-5 text-section font-semibold">{nutrientGroupLabel(g)}</h2>
            <div className="mx-4 divide-y divide-line rounded-card bg-surface">
              {NUTRIENTS.filter((n) => n.group === g).map((def) => {
                const total = sumNutrient(logs, def.key)
                return (
                  <NutrientRow
                    key={def.key}
                    def={def}
                    amount={total.amount}
                    coverage={total.coverage}
                    target={nutrientTarget(def, ctx)}
                    onClick={() => setOpenKey(def.key)}
                  />
                )
              })}
            </div>
          </section>
        ))}
        <p className="mx-5 text-label text-muted">
          {t(
            'Reference values: NIH values for adults (19–50 y), amino acids per WHO/FAO per kg body weight, added sugars and saturated fat max. 10 % of calories. General guidance, not medical advice.',
          )}
        </p>
      </div>
      <NutrientHistorySheet nutrientKey={openKey} endDate={date} ctx={ctx} onClose={() => setOpenKey(null)} />
    </Screen>
  )
}

/** Last 30 days of one nutrient. */
export function NutrientHistorySheet({
  nutrientKey,
  endDate,
  ctx,
  onClose,
}: {
  nutrientKey: string | null
  endDate: string
  ctx: TargetContext
  onClose(): void
}) {
  const foodLogs = useStore((s) => s.foodLogs)
  const byDate = useMemo(() => logsByDate(foodLogs), [foodLogs])
  const def = nutrientKey ? nutrientByKey(nutrientKey) : undefined
  useBackLayer(def != null, onClose)
  if (!def) return null
  const days = Array.from({ length: 30 }, (_, i) => addDays(endDate, i - 29))
  const totals = days.map((d) => {
    const logs = byDate.get(d)
    return logs?.length ? sumNutrient(logs, def.key) : null
  })
  const withData = totals.filter((t): t is NonNullable<typeof t> => t != null && t.coverage > 0)
  const avg = withData.length ? withData.reduce((a, t) => a + t.amount, 0) / withData.length : null
  const avgCoverage = withData.length ? withData.reduce((a, t) => a + t.coverage, 0) / withData.length : 0
  const target = nutrientTarget(def, ctx)

  return (
    <Sheet open onClose={onClose} title={nutrientLabel(def)} size="auto">
      <div className="space-y-4 p-5">
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-card bg-surface-2 p-3">
            <div className="text-label text-muted">{t('Avg. per day (30 days)')}</div>
            <div className="text-value font-semibold tabular-nums">{avg == null ? '–' : fmtAmount(avg, def.unit)}</div>
          </div>
          <div className="rounded-card bg-surface-2 p-3">
            <div className="text-label text-muted">{t('Reference')}</div>
            <div className="text-value font-semibold tabular-nums">
              {target ? `${target.kind === 'max' ? '≤ ' : ''}${fmtAmount(target.value, def.unit)}` : '–'}
            </div>
          </div>
        </div>
        <MiniBars values={totals.map((t) => (t && t.coverage > 0 ? t.amount : null))} color={GROUP_COLOR[def.group]} height={110} />
        <p className="text-label text-muted">
          {t('{n} of 30 days with data', { n: withData.length })}
          {withData.length ? `, ${t('known for {n} % of calories on average', { n: Math.round(avgCoverage * 100) })}` : ''}.
        </p>
      </div>
    </Sheet>
  )
}
