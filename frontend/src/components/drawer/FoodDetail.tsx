import { useEffect, useMemo, useState, type ComponentType, type SVGProps } from 'react'
import { calorieShares, foodAtGrams, hourToTime, portionLabel, portionsFor, quickAmounts, type MacroTotals } from '../../lib/foodLog'
import { dayAfter, type DayAfterRow } from '../../lib/progress'

type DayAfter = NonNullable<ReturnType<typeof dayAfter>>
import { useStore } from '../../store/useStore'
import { eu, fmt0, fmt1, fmtE, fromEnergy, parseNum, toEnergy } from '../../lib/format'
import { amountForTarget, type EnterBy, nutrientAtGrams } from '../../lib/amountByNutrient'
import type { FoodItem, Nutrients, Portion } from '../../lib/types'
import { useUI } from '../../store/useUI'
import { useDayTargets, useDayTotals } from '../../store/selectors'
import { IconHeart, IconPencil, IconReset, IconRuler } from '../icons'
import { Chip } from '../ui/Chip'
import { IconButton } from '../ui/IconButton'
import { Menu, type MenuItem } from '../ui/Menu'
import { EditedNote, NutritionPanel, RecipeSection, UnitPanel } from './FoodCustomize'
import { NutrientBreakdown } from './NutrientBreakdown'
import { t } from '../../i18n'
import { resolveExpression } from './OperatorKeys'
import { AmountField } from '../AmountField'

/**
 * "Today after logging": one compact strip pinned above the food's own numbers, so it never hides behind the
 * numpad. Calories as text + a thin bar (eaten solid, this food lighter), P/F/C as one line. Neutral above the target.
 */
export function DayAfterStrip({ after, added, withPlate = false }: { after: DayAfter; added: number; withPlate?: boolean }) {
  const c = after.calories
  const title = withPlate ? t('Today after logging (with plate)') : t('Today after logging')
  const macro = (label: string, r: DayAfterRow) => (
    <span>
      {label} <strong className="font-semibold text-text">{fmt0(r.after)}</strong>/{fmt0(r.target)}
    </span>
  )
  return (
    <section className="rounded-control bg-surface-2 px-3 py-2" aria-label={title}>
      <div className="flex items-baseline justify-between gap-2 text-body tabular-nums">
        <h4 className="text-micro font-semibold uppercase tracking-wide text-muted">{title}</h4>
        <span aria-hidden>
          <strong>{fmtE(c.after)}</strong>
          <span className="text-muted">
            {' '}
            / {fmtE(c.target)} {eu()}
          </span>
        </span>
      </div>
      {/* Same as the line above, as one sentence for screen readers. */}
      <p className="sr-only" data-testid="day-total">
        {t('Day total with this: {total} / {target} {unit} (+{n})', { total: fmtE(c.after), target: fmtE(c.target), n: fmtE(added) })}
      </p>
      <div className="relative mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-3" aria-hidden>
        <div className="absolute inset-y-0 left-0 bg-kcal" style={{ width: `${c.fracBefore * 100}%` }} />
        <div
          className="absolute inset-y-0 bg-kcal opacity-45"
          style={{ left: `${c.fracBefore * 100}%`, width: `${Math.max(0, c.fracAfter - c.fracBefore) * 100}%` }}
        />
      </div>
      <p className="mt-1.5 flex justify-between text-label text-muted tabular-nums">
        {macro(t('P'), after.protein)}
        {macro(t('F'), after.fat)}
        {macro(t('C'), after.carbs)}
        <span className="sr-only">g</span>
      </p>
    </section>
  )
}

/** Big calories number + P/F/C with their share of the energy, as on the reference detail page. */
export function MacroHeader({ core }: { core: Nutrients }) {
  const shares = calorieShares(core)
  return (
    <div className="grid grid-cols-4 items-end gap-2">
      <div>
        <div className="text-display font-bold leading-none tabular-nums">{fmtE(core.calories)}</div>
        <div className="text-label text-muted">{eu() === 'kJ' ? 'kJ' : t('Calories')}</div>
      </div>
      {(
        [
          ['protein', t('Protein'), 'bg-protein/30 text-text'],
          ['fat', t('Fat'), 'bg-fat/30 text-text'],
          ['carbs', t('Carbs'), 'bg-carbs/30 text-text'],
        ] as const
      ).map(([k, label, pill]) => (
        <div key={k} className="text-center">
          <span className={`mb-1 inline-block rounded-full px-2 py-0.5 text-label tabular-nums ${pill}`}>{shares[k]}%</span>
          <div className="text-value font-semibold tabular-nums">{fmt1(core[k])}</div>
          <div className="text-label text-muted">{label}</div>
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
  /** Where it goes in the menu: plain actions first, then recipe actions, deleting last. */
  group?: 'recipe' | 'delete'
}

/**
 * Food detail before logging: amount + unit, energy split, actions (edit, favorite, explode …),
 * impact on today's targets and the full nutrient breakdown for exactly this amount.
 */
export function FoodDetail({
  food,
  initial,
  actions = [],
  onFavorite,
  onAdd,
  onLog,
  onApply,
  mode = 'log',
  plate,
  menuItems,
  onDraft,
  replacing,
}: {
  food: FoodItem
  initial: { amount: number; portion: Portion }
  actions?: FoodAction[]
  /** Heart in the name row. */
  onFavorite?(): void
  onAdd(amount: number, portion: Portion): void
  onLog(amount: number, portion: Portion): void
  /** `plate`: changes a line on the plate ("Apply"); `edit`: changes a journal entry ("Save"). One button either way. */
  onApply?(amount: number, portion: Portion): void
  mode?: 'log' | 'plate' | 'edit'
  /** Replaces the food's menu (editing a journal entry: duplicate, copy, move, delete). */
  menuItems?: MenuItem[]
  /** Reports the amount as it is typed (to know about unsaved changes). */
  onDraft?(amount: number, portion: Portion): void
  /** Edit mode: the entry's current values, taken out of "Today after logging" (they are replaced). */
  replacing?: MacroTotals
  /**
   * The (other) lines on the plate: they will be logged together with this food, so they count for "Today after
   * logging". With any, the page only adds to the plate ([E-05]): the plate footer logs.
   */
  plate?: { count: number; totals: MacroTotals }
}) {
  const selectedDate = useUI((s) => s.selectedDate)
  const hour = useUI((s) => s.drawerHour)
  const foodLogs = useStore((s) => s.foodLogs)
  const targets = useDayTargets(selectedDate)
  const eaten = useDayTotals(selectedDate)
  const [amount, setAmount] = useState(String(initial.amount))
  const [portion, setPortion] = useState(initial.portion)
  const qty = parseNum(amount) ?? 0
  const grams = qty * portion.grams
  const { core, micros } = foodAtGrams(food, grams)
  const valid = grams > 0
  const unitText = (label: string) => (label === 'g' ? 'g' : portionLabel(label))
  // Enter by: the amount itself, or the energy / protein / fat / carbs it should give (the amount follows).
  const [by, setBy] = useState<EnterBy>('amount')
  const [target, setTarget] = useState('')
  const amountFrom = (raw: string, key: EnterBy, p: Portion) => {
    if (key === 'amount') return
    const v = parseNum(resolveExpression(raw))
    if (v == null) return
    const q = amountForTarget(food.per100g, key, key === 'calories' ? fromEnergy(v) : v, p.grams, p.label === 'g' || p.label === 'ml')
    if (q != null) setAmount(String(q))
  }
  const chooseBy = (key: EnterBy) => {
    if (key !== 'amount') {
      const now = nutrientAtGrams(food.per100g, key, grams) ?? 0
      setTarget(String(key === 'calories' ? Math.round(toEnergy(now) ?? 0) : Math.round(now * 10) / 10))
    }
    setBy(key)
  }
  const onTarget = (v: string) => {
    setTarget(v)
    amountFrom(v, by, portion)
  }
  const byOptions: { key: EnterBy; text: string; name: string }[] = [
    { key: 'amount', text: unitText(portion.label), name: t('Amount') },
    { key: 'calories', text: eu(), name: t('Calories') },
    { key: 'protein', text: t('P'), name: t('Protein') },
    { key: 'fat', text: t('F'), name: t('Fat') },
    { key: 'carbs', text: t('C'), name: t('Carbs') },
  ]
  const byUnit = by === 'amount' ? unitText(portion.label) : by === 'calories' ? eu() : `g ${byOptions.find((o) => o.key === by)!.text}`
  // "As last time": the most recent amount of this food (only when it differs from what is shown).
  const lastTime = useMemo(() => {
    const known = portionsFor(food)
    let best: (typeof foodLogs)[number] | null = null
    for (const e of foodLogs) {
      if (e.foodId !== food.id && e.foodName !== food.name) continue
      if (!best || e.date > best.date || (e.date === best.date && (e.time ?? '') > (best.time ?? ''))) best = e
    }
    if (!best?.servingQty) return null
    const p = known.find((u) => u.label === (best.servingSize ?? 'g'))
    return p ? { qty: best.servingQty, portion: p } : null
  }, [foodLogs, food])
  // The plate is logged with this food, so it belongs to the day afterwards.
  // The plate is logged with this food; an edited entry is already in the day and is replaced.
  const extra = plate?.count
    ? plate.totals
    : replacing
      ? { calories: -replacing.calories, protein: -replacing.protein, fat: -replacing.fat, carbs: -replacing.carbs }
      : null
  const withPlate = extra
    ? {
        calories: eaten.calories + extra.calories,
        protein: eaten.protein + extra.protein,
        fat: eaten.fat + extra.fat,
        carbs: eaten.carbs + extra.carbs,
      }
    : eaten
  const after = targets ? dayAfter(withPlate, core, targets) : null
  const [panel, setPanel] = useState<'unit' | 'nutrition' | null>(null)
  // Menu ([E-09]): the food's actions, own units for every food, nutrition corrections where there is no full editor
  // (Open Food Facts, imports), recipe actions, and deleting from the catalog as the last item.
  // biome-ignore lint/correctness/useExhaustiveDependencies: report the draft whenever amount or unit change
  useEffect(() => {
    onDraft?.(qty, portion)
  }, [qty, portion])
  const menu =
    menuItems ??
    [
      ...actions.filter((a) => !a.group),
      { label: t('Add Unit'), Icon: IconRuler, onClick: () => setPanel('unit') },
      ...(food.source !== 'custom' && food.source !== 'recipe' ? [{ label: t('Edit Nutrition'), Icon: IconPencil, onClick: () => setPanel('nutrition') }] : []),
      ...actions.filter((a) => a.group === 'recipe'),
      ...actions.filter((a) => a.group === 'delete'),
    ].map((a) => ({ label: a.label, Icon: a.Icon, onClick: () => a.onClick(grams) }))
  const shares = calorieShares(core)
  const result = [
    { key: 'calories', value: fmtE(core.calories), label: eu() === 'kJ' ? 'kJ' : t('kcal'), bar: null },
    { key: 'protein', value: fmt1(core.protein), label: t('Protein'), bar: 'bg-protein' },
    { key: 'fat', value: fmt1(core.fat), label: t('Fat'), bar: 'bg-fat' },
    { key: 'carbs', value: fmt1(core.carbs), label: t('Carbs'), bar: 'bg-carbs' },
  ] as const

  return (
    <div className="flex min-h-full flex-col">
      {/* Only the name row stays put; amount, result and the day afterwards scroll with the rest. */}
      <div className="sticky top-0 z-10 flex items-center gap-2 bg-surface px-4 pb-2 pt-1">
        <h3 className="min-w-0 flex-1">
          <span className="block truncate text-section font-semibold">{food.name}</span>
          {food.brand && <span className="block truncate text-label text-muted">{food.brand}</span>}
        </h3>
        {onFavorite && (
          <IconButton label={t('Favorite')} aria-pressed={!!food.favorite} onClick={onFavorite}>
            <IconHeart width={20} height={20} className={food.favorite ? 'fill-current text-accent' : ''} />
          </IconButton>
        )}
        {menu.length > 0 && <Menu label={t('More actions')} items={menu} />}
      </div>

      <div className="space-y-3 px-4 pt-2">
        <AmountField
          food={food}
          amount={amount}
          portion={portion}
          label={food.name}
          name={t('Amount')}
          ops
          autoOpen
          onChange={(a, p) => {
            setAmount(a)
            setPortion(p)
          }}
          enterBy={
            by === 'amount'
              ? undefined
              : { value: target, unit: byUnit, name: byOptions.find((o) => o.key === by)!.name, step: by === 'calories' ? 10 : 1, onChange: onTarget }
          }
        />
        <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 py-1" role="group" aria-label={t('Common sizes')}>
          {lastTime && (lastTime.qty !== qty || lastTime.portion.label !== portion.label) && (
            <Chip
              kind="value"
              onClick={() => {
                setBy('amount')
                setPortion(lastTime.portion)
                setAmount(String(lastTime.qty))
              }}
            >
              <IconReset width={16} height={16} aria-hidden />
              {t('As last time · {amount}', { amount: `${fmt1(lastTime.qty)} ${unitText(lastTime.portion.label)}` })}
            </Chip>
          )}
          {quickAmounts(portion.label).map((q) => (
            <Chip
              key={q}
              kind="value"
              selected={qty === q}
              onClick={() => {
                setBy('amount')
                setAmount(String(q))
              }}
            >
              {fmt1(q)}
              <span aria-hidden className={qty === q ? '' : 'text-muted'}>
                {unitText(portion.label)}
              </span>
            </Chip>
          ))}
        </div>
        {/* What the field is entered in: a segmented control (neutral thumb, never the accent colour). */}
        <div className="flex items-center gap-2">
          <span className="shrink-0 text-label text-muted">{t('Enter in')}</span>
          <div className="segmented hit-44 flex h-9 min-w-0 flex-1 rounded-control bg-surface-2 p-0.5" role="radiogroup" aria-label={t('Enter by')}>
            {byOptions.map((o) => {
              const none = o.key !== 'amount' && !((food.per100g?.[o.key] ?? 0) > 0)
              return (
                <button
                  key={o.key}
                  type="button"
                  role="radio"
                  aria-checked={by === o.key}
                  disabled={none}
                  onClick={() => chooseBy(o.key)}
                  className={`hit-44 min-w-0 flex-1 rounded-[calc(var(--radius-control)-2px)] text-body disabled:opacity-40 ${by === o.key ? 'segmented-thumb bg-surface font-semibold text-text' : 'text-muted'}`}
                >
                  <span aria-hidden>{o.text}</span>
                  <span className="sr-only">{o.name}</span>
                </button>
              )
            })}
          </div>
          {by !== 'amount' && (
            <span className="shrink-0 text-label text-muted tabular-nums" data-testid="amount-from-target">
              = {fmt1(qty)} {unitText(portion.label)}
            </span>
          )}
        </div>

        {/* Result for this amount: four numbers; under each macro a thin bar with its share of the energy. */}
        <dl className="grid grid-cols-4 gap-2 pt-1" data-testid="food-result">
          {result.map((r) => (
            <div key={r.key} className="min-w-0">
              <dd className="text-value tabular-nums">{r.value}</dd>
              <dt className="text-label text-muted">{r.label}</dt>
              {r.bar && (
                <div className="mt-1 h-[3px] overflow-hidden rounded-full bg-surface-3" aria-hidden>
                  <div className={`h-full rounded-full ${r.bar}`} style={{ width: `${shares[r.key]}%` }} />
                </div>
              )}
            </div>
          ))}
        </dl>

        {after && <DayAfterStrip after={after} added={core.calories ?? 0} withPlate={!!plate?.count} />}
      </div>
      <EditedNote food={food} />

      {panel === 'unit' && <UnitPanel food={food} onDone={() => setPanel(null)} />}
      {panel === 'nutrition' && <NutritionPanel key={JSON.stringify(food.per100g)} food={food} onDone={() => setPanel(null)} />}

      <div className="mt-5 space-y-4 px-5 pb-6">
        {food.source === 'recipe' && food.ingredients?.length ? <RecipeSection food={food} /> : null}
        <NutrientBreakdown core={core} micros={micros} />
        {food.source === 'openfoodfacts' && <p className="text-center text-label text-muted">{t('Data from Open Food Facts (community contributions)')}</p>}
      </div>

      {/* Fixed footer: only the buttons. One save rule ([E-05]): with an empty plate add or log just this food;
          otherwise only onto the plate. On a plate line there is one "Apply". */}
      <div className="sticky bottom-0 mt-auto border-t border-line bg-surface px-4 py-3">
        {mode === 'plate' || mode === 'edit' ? (
          <button className="btn btn-primary w-full" disabled={!valid} onClick={() => onApply?.(qty, portion)}>
            {mode === 'edit' ? t('Save') : t('Apply')}
          </button>
        ) : plate?.count ? (
          <button className="btn btn-primary w-full" disabled={!valid} onClick={() => onAdd(qty, portion)}>
            {t('Add to plate ({n})', { n: plate.count + 1 })}
          </button>
        ) : (
          <div className="grid grid-cols-[2fr_3fr] gap-2">
            <button className="btn" disabled={!valid} onClick={() => onAdd(qty, portion)}>
              {t('Add to Plate')}
            </button>
            <button className="btn btn-primary" disabled={!valid} onClick={() => onLog(qty, portion)}>
              {t('Log · {time}', { time: hourToTime(hour ?? 12) })}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
