import { useRef, useState, type ComponentType, type SVGProps } from 'react'
import { calorieShares, foodAtGrams, portionLabel, portionsFor, quickAmounts } from '../../lib/foodLog'
import { eu, fmt1, fmtE, parseNum } from '../../lib/format'
import type { FoodItem, Nutrients, Portion } from '../../lib/types'
import { useUI } from '../../store/useUI'
import { useDayTargets, useDayTotals } from '../../store/selectors'
import { IconBack, IconPencil, IconRuler } from '../icons'
import { EditedNote, NutritionPanel, RecipeSection, UnitPanel } from './FoodCustomize'
import { NutrientBreakdown } from './NutrientBreakdown'
import { t } from '../../i18n'
import { ExpressionResult, OperatorKeys, resolveExpression } from './OperatorKeys'

/** Small progress ring: share of a daily target this food uses (neutral colours, may exceed 100 %). */
function ImpactRing({ label, fraction, color }: { label: string; fraction: number; color: string }) {
  const r = 26,
    c = 2 * Math.PI * r
  return (
    <div className="flex flex-col items-center gap-1">
      <div className="relative h-16 w-16">
        <svg viewBox="0 0 64 64" className="h-16 w-16 -rotate-90" aria-hidden>
          <circle cx="32" cy="32" r={r} fill="none" stroke="var(--color-surface-3)" strokeWidth="5" />
          <circle
            cx="32"
            cy="32"
            r={r}
            fill="none"
            stroke={color}
            strokeWidth="5"
            strokeLinecap="round"
            strokeDasharray={`${c * Math.min(1, fraction)} ${c}`}
          />
        </svg>
        <span className="absolute inset-0 grid place-items-center text-sm font-semibold tabular-nums">{Math.round(fraction * 100)}%</span>
      </div>
      <span className="text-xs text-muted">{label}</span>
    </div>
  )
}

/** Big calories number + P/F/C with their share of the energy, as on the reference detail page. */
export function MacroHeader({ core }: { core: Nutrients }) {
  const shares = calorieShares(core)
  return (
    <div className="grid grid-cols-4 items-end gap-2">
      <div>
        <div className="text-[38px] font-bold leading-none tabular-nums">{fmtE(core.calories)}</div>
        <div className="text-sm text-muted">{eu() === 'kJ' ? 'kJ' : t('Calories')}</div>
      </div>
      {(
        [
          ['protein', t('Protein'), 'bg-protein/30 text-text'],
          ['fat', t('Fat'), 'bg-fat/30 text-text'],
          ['carbs', t('Carbs'), 'bg-carbs/30 text-text'],
        ] as const
      ).map(([k, label, pill]) => (
        <div key={k} className="text-center">
          <span className={`mb-1 inline-block rounded-full px-2 py-0.5 text-xs tabular-nums ${pill}`}>{shares[k]}%</span>
          <div className="text-xl font-semibold tabular-nums">{fmt1(core[k])}</div>
          <div className="text-sm text-muted">{label}</div>
        </div>
      ))}
    </div>
  )
}

export interface FoodAction {
  label: string
  Icon: ComponentType<SVGProps<SVGSVGElement>>
  /** Receives the currently chosen amount in grams (e.g. for "Explode"). */
  onClick(grams: number): void
  pressed?: boolean
}

/**
 * Food detail before logging: amount + unit, energy split, actions (edit, favorite, explode …),
 * impact on today's targets and the full nutrient breakdown for exactly this amount.
 */
export function FoodDetail({
  food,
  initial,
  actions = [],
  onBack,
  onAdd,
  onLog,
}: {
  food: FoodItem
  initial: { amount: number; portion: Portion }
  actions?: FoodAction[]
  onBack(): void
  onAdd(amount: number, portion: Portion): void
  onLog(amount: number, portion: Portion): void
}) {
  const selectedDate = useUI((s) => s.selectedDate)
  const targets = useDayTargets(selectedDate)
  const eaten = useDayTotals(selectedDate)
  const [amount, setAmount] = useState(String(initial.amount))
  const amountInput = useRef<HTMLInputElement>(null)
  const [portion, setPortion] = useState(initial.portion)
  const qty = parseNum(amount) ?? 0
  const grams = qty * portion.grams
  const { core, micros } = foodAtGrams(food, grams)
  const valid = grams > 0
  const units = portionsFor(food)
  const [panel, setPanel] = useState<'unit' | 'nutrition' | null>(null)
  // Own units for every food; nutrition corrections where there is no full editor (Open Food Facts, imports).
  const all: FoodAction[] = [
    ...actions,
    { label: t('Add Unit'), Icon: IconRuler, onClick: () => setPanel(panel === 'unit' ? null : 'unit'), pressed: panel === 'unit' },
    ...(food.source !== 'custom' && food.source !== 'recipe'
      ? [{ label: t('Edit Nutrition'), Icon: IconPencil, onClick: () => setPanel(panel === 'nutrition' ? null : 'nutrition'), pressed: panel === 'nutrition' }]
      : []),
  ]

  return (
    <div className="flex min-h-full flex-col">
      <div className="flex items-center gap-2 px-2 pt-2">
        <button className="rounded-full p-2" onClick={onBack} aria-label={t('Back to search')}>
          <IconBack />
        </button>
        <h3 className="flex-1 truncate pr-8 text-center text-[17px] font-semibold">
          {food.name}
          {food.brand ? <span className="font-normal text-muted"> {t('by {brand}', { brand: food.brand })}</span> : ''}
        </h3>
      </div>

      <EditedNote food={food} />
      <div className="px-5 pt-4">
        <MacroHeader core={core} />
      </div>

      {all.length > 0 && (
        <div className="mt-4 flex gap-1 overflow-x-auto px-3 pb-1 [scrollbar-width:none]">
          {all.map(({ label, Icon, onClick, pressed }) => (
            <button
              key={label}
              onClick={() => onClick(grams)}
              aria-pressed={pressed}
              className="flex w-[74px] shrink-0 flex-col items-center gap-1.5 text-[13px]"
            >
              <span className={`grid h-12 w-12 place-items-center rounded-xl ${pressed ? 'bg-text text-bg' : 'bg-surface-2'}`}>
                <Icon width={20} height={20} />
              </span>
              {label}
            </button>
          ))}
        </div>
      )}

      {panel === 'unit' && <UnitPanel food={food} onDone={() => setPanel(null)} />}
      {panel === 'nutrition' && <NutritionPanel key={JSON.stringify(food.per100g)} food={food} onDone={() => setPanel(null)} />}

      {targets && (
        <section className="mt-4 border-t border-line px-5 pt-4">
          <h4 className="text-lg font-semibold">{t('Impact on Targets')}</h4>
          <p className="mb-3 text-sm text-muted tabular-nums" data-testid="day-total">
            {t('Day total with this: {total} / {target} {unit} (+{n})', {
              total: fmtE(eaten.calories + (core.calories ?? 0)),
              target: fmtE(targets.kcal),
              n: fmtE(core.calories),
            })}
          </p>
          <div className="grid grid-cols-4">
            <ImpactRing label={t('Calories')} fraction={(core.calories ?? 0) / targets.kcal} color="var(--color-kcal)" />
            <ImpactRing label={t('Protein')} fraction={(core.protein ?? 0) / targets.proteinG} color="var(--color-protein)" />
            <ImpactRing label={t('Fat')} fraction={(core.fat ?? 0) / targets.fatG} color="var(--color-fat)" />
            <ImpactRing label={t('Carbs')} fraction={(core.carbs ?? 0) / targets.carbsG} color="var(--color-carbs)" />
          </div>
        </section>
      )}

      <div className="mt-5 space-y-4 px-5 pb-6">
        {food.source === 'recipe' && food.ingredients?.length ? <RecipeSection food={food} /> : null}
        <NutrientBreakdown core={core} micros={micros} />
        {food.source === 'openfoodfacts' && <p className="text-center text-xs text-muted">{t('Data from Open Food Facts (community contributions)')}</p>}
      </div>

      <div className="pb-safe sticky bottom-0 mt-auto space-y-2.5 border-t border-line bg-surface px-4 py-3">
        <label className="flex items-center rounded-xl border border-text/80 bg-surface-2 px-3">
          <input
            ref={amountInput}
            className="w-full bg-transparent py-2.5 text-lg tabular-nums outline-none"
            inputMode="decimal"
            value={amount}
            aria-label={t('Amount')}
            onChange={(e) => setAmount(e.target.value)}
            onFocus={(e) => e.target.select()}
            onBlur={() => setAmount(resolveExpression(amount))}
          />
          <ExpressionResult value={amount} />
          <span className="ml-2 text-muted">{portion.label === 'g' ? 'g' : portionLabel(portion.label)}</span>
          <span className="ml-2">
            <OperatorKeys value={amount} onChange={setAmount} input={amountInput} />
          </span>
        </label>
        <div className="flex gap-2 overflow-x-auto [scrollbar-width:none]" role="group" aria-label={t('Common sizes')}>
          {quickAmounts(portion.label).map((q) => (
            <button
              key={q}
              onClick={() => setAmount(String(q))}
              aria-pressed={qty === q}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-sm tabular-nums ${qty === q ? 'bg-text text-bg' : 'bg-surface-2'}`}
            >
              {fmt1(q)}
            </button>
          ))}
        </div>
        {units.length > 1 && (
          <div className="flex gap-2 overflow-x-auto" role="radiogroup" aria-label={t('Unit')}>
            {units.map((u) => (
              <button
                key={u.label}
                role="radio"
                aria-checked={portion.label === u.label}
                onClick={() => {
                  // Keep the weight when switching units (2 servings of 37.5 g → 75 g).
                  const q = grams > 0 ? grams / u.grams : u.label === 'g' ? 100 : 1
                  const whole = u.label === 'g' || u.label === 'ml'
                  setAmount(String(whole ? Math.round(q) : Math.round(q * 10) / 10))
                  setPortion(u)
                }}
                className={`shrink-0 rounded-full px-4 py-2 text-sm ${portion.label === u.label ? 'bg-text text-bg' : 'bg-surface-2'}`}
              >
                {u.label === 'g' ? 'g' : portionLabel(u.label)}
                {u.label !== 'g' && u.label !== 'ml' ? <span className="opacity-60"> {fmt1(u.grams)} g</span> : ''}
              </button>
            ))}
          </div>
        )}
        <div className="grid grid-cols-2 gap-2">
          <button className="btn !rounded-xl !py-3" disabled={!valid} onClick={() => onAdd(qty, portion)}>
            {t('Add to Plate')}
          </button>
          <button className="btn btn-primary !rounded-xl !py-3" disabled={!valid} onClick={() => onLog(qty, portion)}>
            {t('Log')}
          </button>
        </div>
      </div>
    </div>
  )
}
