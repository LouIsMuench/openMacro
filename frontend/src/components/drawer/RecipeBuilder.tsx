import { NumInput } from '../Numpad'
import { useState } from 'react'
import { todayISO } from '../../lib/dates'
import { buildRecipe, defaultAmount, foodAtGrams, GRAMS, nutrientsForGrams, portionsFor, type RecipeIngredient } from '../../lib/foodLog'
import { eu, fmt0, fmt1, fmtE, parseNum } from '../../lib/format'
import type { FoodItem, Portion } from '../../lib/types'
import { useTargets } from '../../store/selectors'
import { newId, useStore } from '../../store/useStore'
import { useUI } from '../../store/useUI'
import { IconBack, IconPlus, IconTrash } from '../icons'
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
export function RecipeBuilder({ initial, onSave, onCancel }: { initial?: FoodItem; onSave(f: FoodItem): void; onCancel(): void }) {
  const catalog = useStore((s) => s.foods)
  const targets = useTargets()
  const [restored] = useState(() => restoreItems(initial, catalog)) // once, on open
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
    return (
      <div>
        <div className="flex items-center gap-2 px-2 pt-2">
          <button className="rounded-full p-2" onClick={() => setPicking(false)} aria-label={t('Back to recipe')}>
            <IconBack />
          </button>
          <h3 className="flex-1 pr-10 text-center text-section font-semibold">{t('Add Ingredient')}</h3>
        </div>
        <CatalogSearch
          onPick={(food) => {
            if (food.id === initial?.id) return // a recipe can't contain itself
            const { amount, portion } = defaultAmount(food)
            setItems([...items, { key: newId(), food, amount: String(amount), portion }])
            setPicking(false)
          }}
        />
      </div>
    )
  }

  return (
    <div className="flex min-h-full flex-col">
      <div className="flex items-center gap-2 px-2 pt-2">
        <button className="rounded-full p-2" onClick={onCancel} aria-label={t('Cancel recipe')}>
          <IconBack />
        </button>
        <h3 className="flex-1 pr-10 text-center text-section font-semibold">{initial ? t('Edit Recipe') : t('Create Recipe')}</h3>
      </div>

      <div className="space-y-5 px-5 pb-6 pt-3">
        <Field label={t('Recipe Name')} required>
          <input className="field" placeholder={t('Enter recipe name')} value={name} onChange={(e) => setName(e.target.value)} autoFocus={!initial} />
        </Field>
        <Field label={t('Serving Quantity')} required>
          <NumInput className="field tabular-nums" value={servings} onChange={setServings} label={t('Serving Quantity')} ops={false} />
        </Field>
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
          <div className="flex items-center justify-between">
            <div>
              <div className="text-body font-medium">{t('Ingredients')}</div>
              <div className="text-label text-muted tabular-nums">{t('Weight of ingredients is {n} g', { n: fmt0(rawWeight) })}</div>
            </div>
            <button className="grid h-11 w-11 place-items-center rounded-full bg-surface-2" onClick={() => setPicking(true)} aria-label={t('Add ingredient')}>
              <IconPlus />
            </button>
          </div>
          {restored.missing.length > 0 && (
            <p className="mt-2 text-label text-muted">No longer in your catalog (removed on save): {restored.missing.join(', ')}</p>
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
                      {it.food.brand ? ` by ${it.food.brand}` : ''}
                    </div>
                    <div className="truncate text-label text-muted tabular-nums">
                      {fmtE(m.calories)} {eu()} {fmt0(m.protein)}P {fmt0(m.fat)}F {fmt0(m.carbs)}C • {fmt0(g)} g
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
                  <button className="p-1 text-muted" onClick={() => setItems(items.filter((x) => x.key !== it.key))} aria-label={`Remove ${it.food.name}`}>
                    <IconTrash width={16} height={16} />
                  </button>
                </li>
              )
            })}
          </ul>
        </section>

        <section>
          <h4 className="mb-1.5 text-section font-semibold">
            {t('Steps')} <span className="text-label font-normal text-muted">{t('optional · one per line')}</span>
          </h4>
          <textarea
            className="field min-h-24 text-body"
            value={steps}
            onChange={(e) => setSteps(e.target.value)}
            aria-label={t('Preparation steps')}
            placeholder={'Bring water to a boil\nAdd oats, stir 3 min'}
          />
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

      <div className="pb-safe sticky bottom-0 mt-auto border-t border-line bg-surface px-4 py-3">
        <button
          className="btn btn-primary w-full !rounded-control !py-3 text-body"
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
