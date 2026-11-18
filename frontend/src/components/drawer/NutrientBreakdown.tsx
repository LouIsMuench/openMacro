import { useState } from 'react'
import { netCarbs, nutrientByKey, NUTRIENTS, nutrientTarget, type ResolvedTarget } from '../../lib/nutrients'
import { pctOfTarget } from '../../lib/metrics'
import type { Nutrients } from '../../lib/types'
import { useDayTargets, useNutrientContext } from '../../store/selectors'
import { useUI } from '../../store/useUI'
import { GROUP_COLOR } from '../nutrientColors'
import { t } from '../../i18n'
import { nutrientLabel } from '../../i18n/nutrients'
import { eu, fmtAmount, toEnergy } from '../../lib/format'
import { ProgressBar, targetShares } from '../ui/ProgressBar'

type Row = { key: string; label: string; unit: string; amount: number | null; target: ResolvedTarget | null; color: string; core?: boolean }

function NutrientLine({ row }: { row: Row }) {
  const none = row.amount == null
  const pct = row.target && row.amount != null ? pctOfTarget(row.amount, row.target.value) : null
  return (
    <div className="py-2">
      <div className="flex items-baseline gap-2 text-body">
        <span className={`flex-1 ${row.core ? 'font-semibold' : ''} ${none ? 'text-muted' : ''}`}>{row.label}</span>
        <span className="tabular-nums">
          {none ? <span className="text-muted">–</span> : fmtAmount(row.amount!, row.unit)}
          {row.target && (
            <span className="text-muted">
              {' '}
              / {row.target.kind === 'max' ? '≤ ' : ''}
              {fmtAmount(row.target.value, row.unit)}
            </span>
          )}
        </span>
        <span className="w-16 text-right text-label tabular-nums text-muted">{pct != null ? `${pct} %` : t('no target')}</span>
      </div>
      {row.target && (
        <ProgressBar
          {...targetShares(row.amount ?? 0, row.target.value, 1.1)}
          color={row.color}
          fill="width"
          track="surface-3"
          markerStyle="pin"
          className="mt-1 h-1.5"
        />
      )}
    </div>
  )
}

/**
 * Full nutrient breakdown of an amount of food (carbs, fats, protein + amino acids, vitamins, minerals, other),
 * each against today's target. Nutrients without data are collapsed behind a toggle.
 */
export function NutrientBreakdown({ core, micros }: { core: Nutrients; micros: Record<string, number> }) {
  const targets = useDayTargets(useUI((s) => s.selectedDate))
  const { ctx } = useNutrientContext()
  const [allRows, setAllRows] = useState(false)

  const micro = (key: string): Row => {
    const def = nutrientByKey(key)!
    const raw = key === 'fiber' || key === 'alcohol' ? core[key] : micros[key]
    return { key, label: nutrientLabel(def), unit: def.unit, amount: raw ?? null, target: nutrientTarget(def, ctx), color: GROUP_COLOR[def.group] }
  }
  const coreRow = (key: 'calories' | 'protein' | 'fat' | 'carbs', label: string, unit: string, target: number | undefined, color: string): Row => ({
    key,
    label,
    unit,
    // Energy in the chosen unit (kcal / kJ); grams unchanged.
    amount: key === 'calories' ? toEnergy(core[key]) : (core[key] ?? null),
    target: target ? { kind: 'min', value: key === 'calories' ? toEnergy(target)! : target } : null,
    color,
    core: true,
  })
  const groupKeys = (g: string) => NUTRIENTS.filter((n) => n.group === g).map((n) => n.key)

  const sections: { title: string; rows: Row[] }[] = [
    {
      title: t('Carb Breakdown'),
      rows: [
        coreRow('carbs', t('Carbs'), 'g', targets?.carbsG, 'var(--color-carbs)'),
        micro('fiber'),
        { key: 'net', label: t('Net (non-fiber)'), unit: 'g', amount: netCarbs(core), target: null, color: 'var(--color-carbs)' },
        micro('Starch (g)'),
        micro('Sugars (g)'),
        micro('Sugars Added (g)'),
      ],
    },
    {
      title: t('Fat Breakdown'),
      rows: [
        coreRow('fat', t('Fat'), 'g', targets?.fatG, 'var(--color-fat)'),
        ...[
          'Monounsaturated Fat (g)',
          'Polyunsaturated Fat (g)',
          'Omega-3 (g)',
          'Omega-3 ALA (g)',
          'Omega-3 DHA (g)',
          'Omega-3 EPA (g)',
          'Omega-6 (g)',
          'Saturated Fat (g)',
          'Trans Fat (g)',
        ].map(micro),
      ],
    },
    {
      title: t('Protein Breakdown'),
      rows: [coreRow('protein', t('Protein'), 'g', targets?.proteinG, 'var(--color-protein)'), ...groupKeys('Amino Acids').map(micro)],
    },
    { title: t('Vitamins'), rows: groupKeys('Vitamins').map(micro) },
    { title: t('Minerals'), rows: groupKeys('Minerals').map(micro) },
    {
      title: t('Other'),
      rows: [
        coreRow('calories', t('Calories'), eu(), targets?.kcal, 'var(--color-kcal)'),
        micro('alcohol'),
        micro('Caffeine (mg)'),
        micro('Cholesterol (mg)'),
        micro('Water (g)'),
      ],
    },
  ]
  const visible = sections.map((s) => ({ ...s, rows: s.rows.filter((r) => allRows || r.core || r.amount != null) })).filter((s) => s.rows.length)
  const hidden = sections.reduce((a, s) => a + s.rows.filter((r) => !r.core && r.amount == null).length, 0)

  return (
    <div className="space-y-4">
      {visible.map((s) => (
        <section key={s.title}>
          <h4 className="mb-1 text-section font-semibold">{s.title}</h4>
          <div className="divide-y divide-line">
            {s.rows.map((r) => (
              <NutrientLine key={r.key} row={r} />
            ))}
          </div>
        </section>
      ))}
      {hidden > 0 && (
        <button className="w-full rounded-card bg-surface-2 px-4 py-3 text-left text-body" onClick={() => setAllRows((v) => !v)}>
          {allRows ? t('Show only nutrients with data') : t('{n} nutrients without data hidden – show', { n: hidden })}
        </button>
      )}
    </div>
  )
}
