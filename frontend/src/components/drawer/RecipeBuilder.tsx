import { NumInput } from '../Numpad'
import { useEffect, useRef, useState } from 'react'
import { todayISO } from '../../lib/dates'
import { buildRecipe, defaultAmount, foodAtGrams, GRAMS, nutrientsForGrams, portionsFor, type RecipeIngredient } from '../../lib/foodLog'
import { eu, fmt0, fmt1, fmtE, parseNum } from '../../lib/format'
import type { FoodItem, Portion } from '../../lib/types'
import { useTargets } from '../../store/selectors'
import { newId, useStore } from '../../store/useStore'
import { useUI } from '../../store/useUI'
import { IconChevron, IconPlus, IconTrash } from '../icons'
import { IconButton } from '../ui/IconButton'
import { CatalogSearch } from './CatalogSearch'
import { NutrientBreakdown } from './NutrientBreakdown'
import { AmountField } from '../AmountField'
import { Segmented } from '../Segmented'
import { t } from '../../i18n'

type Item = { key: string; food: FoodItem; amount: string; portion: Portion }

/** Restores the editable ingredient list of an existing recipe from the catalog. */
function restoreItems(recipe: FoodItem | undefined, catalog: FoodItem[]): { items: Item[]; missing: string[] } {
  const items: Item[] = []
  const missing: string[] = []
  for (const i of recipe?.ingredients ?? []) {
    const food = catalog.find((f) => f.id === i.foodId)
    if (!food) {
      missing.push(i.name)
      continue
    }
    const unit = i.unit ? portionsFor(food).find((p) => p.label === i.unit) : undefined
    items.push(
      unit && i.qty != null
        ? { key: newId(), food, amount: String(i.qty), portion: unit }
        : { key: newId(), food, amount: String(Math.round(i.grams * 10) / 10), portion: GRAMS },
    )
  }
  return { items, missing }
}

function Field({ label, required, children, hint }: { label: string; required?: boolean; children: React.ReactNode; hint?: string }) {
  return (
    // biome-ignore lint/a11y/noLabelWithoutControl: the input is passed in as children
    <label className="block">
      <span className="mb-1.5 flex justify-between text-body font-medium">
        {label}
        {required && <span className="text-label font-normal text-muted">{t('Required')}</span>}
      </span>
      {children}
      {hint && <span className="mt-1 block text-label text-muted">{hint}</span>}
    </label>
  )
}

function MacroCard({
  label,
  value,
  unit,
  per,
  target,
  color,
}: {
  label: string
  value: number | null
  unit: string
  per: string
  target?: number
  color: string
}) {
  const v = value ?? 0
  const scale = Math.max(v, target ?? 0, 1e-9) * 1.1
  return (
    <div className="rounded-control border border-line p-3">
      <div className="text-body font-medium">{label}</div>
      <div className="text-label text-muted tabular-nums">
        {unit === eu() ? fmtE(v) : fmt1(v)} {unit} {per}
      </div>
      <div className="relative mt-2 h-1.5 rounded-full bg-surface-3">
        <div className="h-full rounded-full" style={{ width: `${Math.min(1, v / scale) * 100}%`, background: color }} />
        {target ? <span className="absolute -top-0.5 h-2.5 w-0.5 rounded-full bg-text" style={{ left: `${(target / scale) * 100}%` }} /> : null}
      </div>
    </div>
  )
}

/**
 * Recipe builder: name, number of servings, optional total (cooked) weight, ingredients with amounts,
 * and the live nutrition per serving or for the whole recipe. Also used to edit an existing recipe.
 */
export function RecipeBuilder({
  initial,
  start,
  onSave,
  onCancel,
  onDirty,
}: {
  initial?: FoodItem
  /** Ingredients to start a new recipe with (e.g. the foods on the plate, [R-04]). */
  start?: { food: FoodItem; amount: string; portion: Portion }[]
  onSave(f: FoodItem): void
  onCancel(): void
  onDirty?(dirty: boolean): void
}) {
  const catalog = useStore((s) => s.foods)
  const targets = useTargets()
  // once, on open
  const [restored] = useState(() => (start ? { items: start.map((i) => ({ ...i, key: newId() })), missing: [] } : restoreItems(initial, catalog)))
  const [name, setName] = useState(initial?.name ?? '')
  const [servings, setServings] = useState(String(initial?.recipeServings ?? 1))
  const rawInitial = initial?.ingredients?.reduce((a, i) => a + i.grams, 0) ?? 0
  const [weight, setWeight] = useState(initial?.recipeWeightG && Math.abs(initial.recipeWeightG - rawInitial) > 0.5 ? String(initial.recipeWeightG) : '')
  const [items, setItems] = useState<Item[]>(restored.items)
  const [steps, setSteps] = useState((initial?.recipeSteps ?? []).join('\n'))
  // The ingredient picker is a back-button layer (UI store), so Android back returns to the recipe.
  const picking = useUI((s) => s.drawerPicking)
  const setPicking = (v: boolean) => useUI.getState().set({ drawerPicking: v })
  const [view, setView] = useState<'serving' | 'recipe'>('serving')
  const [more, setMore] = useState(!!(weight || steps))
  // Ingredients picked in the search before they are taken over ("✓" toggles, several at once).
  const [picked, setPicked] = useState<FoodItem[]>([])

  // Unsaved changes: anything differs from how the page opened (a recipe started from the plate counts as new).
  const snapshot = JSON.stringify([name, servings, weight, steps, items.map((i) => [i.food.id, i.amount, i.portion.label])])
  const first = useRef(snapshot)
  const dirty = snapshot !== first.current || (!!start && !initial)
  useEffect(() => onDirty?.(dirty), [dirty, onDirty])

  const ingredients: RecipeIngredient[] = items
    .map((i) => ({ food: i.food, grams: (parseNum(i.amount) ?? 0) * i.portion.grams, qty: parseNum(i.amount) ?? undefined, unit: i.portion.label }))
    .filter((i) => i.grams > 0)
  const rawWeight = ingredients.reduce((a, i) => a + i.grams, 0)
  const n = parseNum(servings)
  const w = parseNum(weight)
  const opts = { cookedWeightG: w ?? undefined, servings: n && n > 0 ? n : 1, today: todayISO() }
  const preview = ingredients.length ? buildRecipe(initial?.id ?? 'preview', name || t('Recipe'), ingredients, opts) : null
  const valid = name.trim().length > 0 && ingredients.length > 0 && n != null && n > 0
  const shown = preview ? foodAtGrams(preview, view === 'serving' ? preview.defaultServing!.grams : preview.recipeWeightG!) : null
  const per = view === 'serving' ? t('per serving') : t('per recipe')
  const perServing = (v: number | undefined) => (v == null ? undefined : view === 'serving' ? v : undefined)

  if (picking) {
    const take = () => {
      setItems([
        ...items,
        ...picked.map((food) => {
          const { amount, portion } = defaultAmount(food)
          return { key: newId(), food, amount: String(amount), portion }
        }),
      ])
      setPicked([])
      setPicking(false)
    }
    return (
      <div className="flex min-h-full flex-col">
        <h3 className="truncate px-4 pt-1 text-section font-semibold">{t('Add ingredients')}</h3>
        <CatalogSearch
          multi
          inPlate={new Set(picked.map((f) => f.id))}
          onPick={(food) => {
            if (food.id === initial?.id) return // a recipe can't contain itself
            setPicked((p) => (p.some((f) => f.id === food.id) ? p.filter((f) => f.id !== food.id) : [...p, food]))
          }}
        />
        <div className="sticky bottom-0 mt-auto border-t border-line bg-surface px-4 py-3">
          <button className="btn btn-primary w-full" disabled={!picked.length} onClick={take}>
            {t('Use {n} ingredients', { n: picked.length })}
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="flex min-h-full flex-col">
      <h3 className="truncate px-4 pt-1 text-section font-semibold">{initial ? t('Edit Recipe') : t('Create Recipe')}</h3>

      <div className="space-y-5 px-4 pb-6 pt-3">
        <Field label={t('Recipe Name')} required>
          <input className="field" placeholder={t('Enter recipe name')} value={name} onChange={(e) => setName(e.target.value)} autoFocus={!initial} />
        </Field>
        <Field label={t('Serving Quantity')} required>
          <NumInput className="field tabular-nums" value={servings} onChange={setServings} label={t('Serving Quantity')} ops={false} />
        </Field>
        <section>
          <div className="flex items-center justify-between">
            <div>
              <div className="text-body font-medium">{t('Ingredients')}</div>
              <div className="text-label text-muted tabular-nums">{t('Weight of ingredients is {n} g', { n: fmt0(rawWeight) })}</div>
            </div>
            <button className="btn" onClick={() => setPicking(true)}>
              <IconPlus width={20} height={20} aria-hidden />
              {t('Add ingredients')}
            </button>
          </div>
          {restored.missing.length > 0 && (
            <p className="mt-2 text-label text-muted">{t('No longer in your catalog (removed on save): {list}', { list: restored.missing.join(', ') })}</p>
          )}
          <ul className="mt-2 divide-y divide-line">
            {items.map((it) => {
              const g = (parseNum(it.amount) ?? 0) * it.portion.grams
              const m = nutrientsForGrams(it.food.per100g!, g)
              return (
                <li key={it.key} className="flex items-center gap-2 py-2.5">
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-body font-medium">
                      {it.food.name}
                      {it.food.brand ? ` ${t('by {brand}', { brand: it.food.brand })}` : ''}
                    </div>
                    <div className="truncate text-label text-muted tabular-nums">
                      {fmtE(m.calories)} {eu()} · {fmt0(m.protein)} {t('P')} · {fmt0(m.fat)} {t('F')} · {fmt0(m.carbs)} {t('C')} · {fmt0(g)} g
                    </div>
                  </div>
                  <AmountField
                    className="w-40 shrink-0"
                    steppers={false}
                    food={it.food}
                    amount={it.amount}
                    portion={it.portion}
                    label={it.food.name}
                    onChange={(amount, portion) => setItems(items.map((x) => (x.key === it.key ? { ...x, amount, portion } : x)))}
                  />
                  <IconButton label={t('Remove {name}', { name: it.food.name })} onClick={() => setItems(items.filter((x) => x.key !== it.key))}>
                    <IconTrash width={20} height={20} />
                  </IconButton>
                </li>
              )
            })}
          </ul>
        </section>

        <section>
          <button
            type="button"
            className="flex min-h-11 w-full items-center justify-between text-body font-semibold"
            aria-expanded={more}
            onClick={() => setMore((m) => !m)}
          >
            {t('Weight after cooking and steps')}
            <IconChevron width={20} height={20} className={`text-muted ${more ? '-rotate-90' : 'rotate-90'}`} aria-hidden />
          </button>
          {more && (
            <div className="space-y-5 pt-2">
              <Field
                label={t('Total Weight')}
                hint={
                  preview && n && n > 0
                    ? `${t('Per serving weight will be {n} g', { n: fmt1(preview.defaultServing!.grams) })}${w ? '' : ` ${t('(sum of ingredients)')}`}`
                    : t('Weight for all servings this recipe makes combined')
                }
              >
                <div className="relative">
                  <NumInput
                    className="field !pr-8 tabular-nums"
                    placeholder={t('Enter weight after preparation')}
                    value={weight}
                    onChange={setWeight}
                    label={t('Total Weight')}
                    unit="g"
                    ops={false}
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-muted">g</span>
                </div>
              </Field>

              <section>
                <h4 className="mb-1.5 text-body font-medium">
                  {t('Steps')} <span className="text-label font-normal text-muted">{t('optional · one per line')}</span>
                </h4>
                <textarea
                  className="field min-h-24 text-body"
                  value={steps}
                  onChange={(e) => setSteps(e.target.value)}
                  aria-label={t('Preparation steps')}
                  placeholder={t('e.g. Bring water to a boil')}
                />
              </section>
            </div>
          )}
        </section>

        {shown && (
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-section font-semibold">{t('Nutrition')}</h4>
              <Segmented
                label={t('Nutrition for')}
                size="sm"
                value={view}
                onChange={setView}
                options={[
                  ['serving', t('Serving')],
                  ['recipe', t('Recipe')],
                ]}
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <MacroCard label={t('Calories')} value={shown.core.calories} unit={eu()} per={per} target={perServing(targets?.kcal)} color="var(--color-kcal)" />
              <MacroCard
                label={t('Protein')}
                value={shown.core.protein}
                unit="g"
                per={per}
                target={perServing(targets?.proteinG)}
                color="var(--color-protein)"
              />
              <MacroCard label={t('Fat')} value={shown.core.fat} unit="g" per={per} target={perServing(targets?.fatG)} color="var(--color-fat)" />
              <MacroCard label={t('Carbs')} value={shown.core.carbs} unit="g" per={per} target={perServing(targets?.carbsG)} color="var(--color-carbs)" />
            </div>
            <NutrientBreakdown core={shown.core} micros={shown.micros} />
          </section>
        )}
      </div>

      <div className="sticky bottom-0 mt-auto grid grid-cols-[2fr_3fr] gap-2 border-t border-line bg-surface px-4 py-3">
        <button className="btn" onClick={onCancel}>
          {t('Cancel')}
        </button>
        <button
          className="btn btn-primary"
          disabled={!valid}
          onClick={() => {
            const lines = steps
              .split('\n')
              .map((l) => l.trim())
              .filter(Boolean)
            onSave({ ...buildRecipe(initial?.id ?? newId(), name, ingredients, opts), recipeSteps: lines.length ? lines : undefined })
          }}
        >
          {initial ? t('Save Recipe') : t('Create Recipe')}
        </button>
      </div>
    </div>
  )
}
