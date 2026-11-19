import { locale, t, tn } from '../../i18n'
import { useEffect, useState } from 'react'
import { useBackLayer } from '../useBackLayer'
import { addUserPortion, correctNutrition, removeUserPortion, resetNutrition, scaledYield, scaleIngredients } from '../../lib/foodEdits'
import { caloriesFromInput, kcalFromMacros } from '../../lib/foodLog'
import { fmt0, fmt1, parseNum, roundE } from '../../lib/format'
import type { FoodItem } from '../../lib/types'
import { undoable } from '../../store/undo'
import { useStore } from '../../store/useStore'
import { IconBack, IconTrash } from '../icons'
import { NumInput } from '../Numpad'
import { Chip } from '../ui/Chip'
import { IconButton } from '../ui/IconButton'
import { MacroLine } from '../ui/MacroLine'
import { NutrientFields, type NutrientValues } from './NutrientFields'

/** Saves a changed food; the toast offers "Undo". */
const save = (food: FoodItem, toast: string) => undoable(toast, () => useStore.getState().saveFood(food))

/** "Add unit": your own unit for any food ("1 slice = 30 g"), plus the list of your units to remove. */
export function UnitPanel({ food, onDone }: { food: FoodItem; onDone(): void }) {
  const [label, setLabel] = useState('')
  const [grams, setGrams] = useState('')
  const g = parseNum(grams) ?? 0
  const valid = label.trim().length > 0 && label.trim().toLowerCase() !== 'g' && g > 0
  return (
    <section className="mx-4 mt-4 space-y-3 rounded-card bg-surface-2 p-4" aria-label={t('Your units')}>
      <h4 className="font-semibold">{t('Add unit')}</h4>
      <form
        className="flex items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          if (!valid) return
          save(addUserPortion(food, { label, grams: g }), t('Unit “{name}” added', { name: label.trim() }))
          setLabel('')
          setGrams('')
        }}
      >
        <span className="text-label text-muted">1</span>
        <input
          className="field min-h-11"
          placeholder={t('e.g. slice')}
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          aria-label={t('Unit name')}
          autoFocus
        />
        <span className="text-label text-muted">=</span>
        <NumInput
          className="field min-h-11 !w-20 text-right tabular-nums"
          placeholder="30"
          value={grams}
          onChange={(v) => setGrams(v)}
          aria-label={t('Grams per unit')}
        />
        <span className="text-label text-muted">g</span>
        {/* Not the accent: the page's footer keeps the one primary button. */}
        <button type="submit" className="btn on-bg min-h-11 !px-3" disabled={!valid}>
          {t('Add')}
        </button>
      </form>
      {(food.userPortions?.length ?? 0) > 0 && (
        <ul className="divide-y divide-line text-body">
          {food.userPortions!.map((p) => (
            <li key={p.label} className="flex items-center justify-between py-1">
              <span>
                1 {p.label} = {fmt1(p.grams)} g
              </span>
              <IconButton
                label={t('Remove unit {name}', { name: p.label })}
                onClick={() => save(removeUserPortion(food, p.label), t('Unit “{name}” removed', { name: p.label }))}
              >
                <IconTrash width={20} height={20} />
              </IconButton>
            </li>
          ))}
        </ul>
      )}
      <p className="text-label text-muted">{t('Your units stay when the product is loaded again from Open Food Facts.')}</p>
      <button className="btn on-bg w-full" onClick={onDone}>
        {t('Done')}
      </button>
    </section>
  )
}

/** "Edit nutrition": correct the values per 100 g; the original stays for "Reset". */
export function NutritionPanel({ food, onDone }: { food: FoodItem; onDone(): void }) {
  const n = food.per100g ?? { calories: null, protein: null, carbs: null, fat: null }
  const s = (v: number | null | undefined) => (v == null ? '' : String(v))
  const [v, setV] = useState<NutrientValues>({
    kcal: s(n.calories == null ? null : roundE(n.calories)),
    protein: s(n.protein),
    fat: s(n.fat),
    carbs: s(n.carbs),
  })
  const num = (k: keyof NutrientValues) => parseNum(v[k]) ?? 0
  const macroKcal = kcalFromMacros(num('protein'), num('carbs'), num('fat'))
  const orig = food.originalNutrition?.per100g
  return (
    <section className="mx-4 mt-4 space-y-3 rounded-card bg-surface-2 p-4" aria-label={t('Edit nutrition')}>
      <h4 className="font-semibold">
        {t('Edit nutrition')} <span className="text-label font-normal text-muted">{t('per 100 g')}</span>
      </h4>
      <NutrientFields values={v} onChange={setV} kcalPlaceholder={String(roundE(macroKcal))} />
      {orig && (
        <p className="text-label text-muted">
          {t('Original:')} <MacroLine values={orig} format={fmt1} />
        </p>
      )}
      {/* Not the accent: the page's footer keeps the one primary button. */}
      <div className="grid grid-cols-2 gap-2">
        <button className="btn on-bg" onClick={onDone}>
          {t('Cancel')}
        </button>
        <button
          className="btn on-bg"
          onClick={() => {
            save(
              correctNutrition(food, {
                calories: caloriesFromInput(parseNum(v.kcal), num('protein'), num('carbs'), num('fat')),
                protein: num('protein'),
                carbs: num('carbs'),
                fat: num('fat'),
              }),
              t('Nutrition saved'),
            )
            onDone()
          }}
        >
          {t('Save')}
        </button>
      </div>
    </section>
  )
}

/** Small "edited" note with Reset for foods whose nutrition you corrected. */
export function EditedNote({ food }: { food: FoodItem }) {
  if (!food.originalNutrition) return null
  return (
    <p className="mt-1 text-center text-label text-muted" data-testid="edited-note">
      {t('Nutrition edited by you')} ·{' '}
      <button className="hit-44 underline underline-offset-2" onClick={() => save(resetNutrition(food), t('Original nutrition restored'))}>
        {t('Reset')}
      </button>
    </p>
  )
}

const FACTORS = [0.5, 1, 2, 3]

/** Recipe page: ingredients for a chosen batch size, the preparation steps and the "Prepare" mode. */
export function RecipeSection({ food }: { food: FoodItem }) {
  const [factor, setFactor] = useState(1)
  const [custom, setCustom] = useState('')
  const [preparing, setPreparing] = useState(false)
  const ingredients = scaleIngredients(food.ingredients ?? [], factor)
  const y = scaledYield(food, factor)
  const steps = food.recipeSteps ?? []
  const amount = (i: (typeof ingredients)[number]) =>
    i.qty != null && i.unit && i.unit !== 'g' ? `${fmt1(i.qty)} ${i.unit} · ${fmt0(i.grams)} g` : `${fmt1(i.grams)} g`
  return (
    <section>
      <div className="mb-1 flex items-center justify-between gap-2">
        <h4 className="text-section font-semibold">{t('Ingredients')}</h4>
        <div className="flex items-center gap-1" role="radiogroup" aria-label={t('Batch size')}>
          {FACTORS.map((f) => (
            <Chip
              key={f}
              kind="value"
              radio
              selected={factor === f && !custom}
              onClick={() => {
                setFactor(f)
                setCustom('')
              }}
              className="!px-2.5 text-label"
            >
              ×{f.toLocaleString(locale())}
            </Chip>
          ))}
          <NumInput
            className="field min-h-11 !w-14 !px-2 text-center text-label"
            placeholder="×"
            aria-label={t('Custom batch size')}
            value={custom}
            onChange={(v) => {
              setCustom(v)
              const n = parseNum(v)
              if (n && n > 0) setFactor(n)
            }}
          />
        </div>
      </div>
      <ul className="divide-y divide-line text-body">
        {ingredients.map((i, k) => (
          <li key={k} className="flex justify-between gap-3 py-2">
            <span className="truncate">{i.name}</span>
            <span className="shrink-0 tabular-nums text-muted">{amount(i)}</span>
          </li>
        ))}
      </ul>
      {(y.servings || y.weightG) && (
        <p className="mt-1 text-label text-muted">
          {y.servings ? tn(y.servings, 'Makes {n} serving', 'Makes {n} servings') : t('Makes')}
          {y.servings && y.weightG ? ' · ' : ''}
          {y.weightG ? `${fmt0(y.weightG)} g` : ''}
        </p>
      )}
      {steps.length > 0 && (
        <>
          <h4 className="mb-1 mt-4 text-section font-semibold">{t('Steps')}</h4>
          <ol className="list-decimal space-y-1 pl-5 text-body">
            {steps.map((s, k) => (
              <li key={k}>{s}</li>
            ))}
          </ol>
        </>
      )}
      <button className="btn mt-3 w-full" onClick={() => setPreparing(true)}>
        {t('Prepare')}
        {factor !== 1 ? ` ×${factor.toLocaleString(locale())}` : ''}
      </button>
      {preparing && (
        <PrepareMode
          name={food.name}
          ingredients={ingredients.map(amount).map((a, k) => `${ingredients[k].name} – ${a}`)}
          steps={steps}
          onClose={() => setPreparing(false)}
        />
      )}
    </section>
  )
}

/**
 * Step-by-step cooking view: ingredients first, then one step per screen in large type. Keeps the screen on
 * (Screen Wake Lock API, where supported) while open.
 */
function PrepareMode({ name, ingredients, steps, onClose }: { name: string; ingredients: string[]; steps: string[]; onClose(): void }) {
  const pages = [
    { title: t('Ingredients'), body: ingredients },
    ...steps.map((s, k) => ({ title: t('Step {n} of {total}', { n: k + 1, total: steps.length }), body: [s] })),
  ]
  const [i, setI] = useState(0)
  useBackLayer(true, onClose)
  useEffect(() => {
    let lock: WakeLockSentinel | null = null
    let alive = true
    const request = () => {
      if (!('wakeLock' in navigator) || document.visibilityState !== 'visible') return
      navigator.wakeLock.request('screen').then(
        (l) => {
          if (alive) lock = l
          else void l.release()
        },
        () => {
          /* not allowed – fine */
        },
      )
    }
    request()
    // The lock is released when the page is hidden; take it again on return.
    document.addEventListener('visibilitychange', request)
    return () => {
      alive = false
      document.removeEventListener('visibilitychange', request)
      void lock?.release()
    }
  }, [])
  const page = pages[i]
  return (
    <div className="pt-safe pb-safe fixed inset-0 z-50 flex flex-col bg-bg" role="dialog" aria-label={t('Prepare {name}', { name })}>
      <div className="flex items-center gap-2 px-2 pt-2">
        <IconButton label={t('Close prepare mode')} onClick={onClose}>
          <IconBack />
        </IconButton>
        <h3 className="flex-1 truncate pr-12 text-center text-section font-semibold">{name}</h3>
      </div>
      <div className="flex-1 overflow-y-auto px-6 py-6">
        <div className="mb-3 text-label text-muted">{page.title}</div>
        {i === 0 ? (
          <ul className="space-y-2 text-value">
            {page.body.map((b, k) => (
              <li key={k}>{b}</li>
            ))}
          </ul>
        ) : (
          <p className="text-title leading-snug">{page.body[0]}</p>
        )}
        {steps.length === 0 && <p className="mt-6 text-label text-muted">{t('No steps yet – add them in the recipe editor.')}</p>}
      </div>
      <div className="grid grid-cols-2 gap-2 border-t border-line px-4 py-3">
        <button className="btn !py-3" disabled={i === 0} onClick={() => setI(i - 1)}>
          {t('Back')}
        </button>
        {i < pages.length - 1 ? (
          <button className="btn btn-primary !py-3" onClick={() => setI(i + 1)}>
            {t('Next')}
          </button>
        ) : (
          <button className="btn btn-primary !py-3" onClick={onClose}>
            {t('Done')}
          </button>
        )}
      </div>
    </div>
  )
}
