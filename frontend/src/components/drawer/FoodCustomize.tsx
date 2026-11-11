import { locale, t, tn } from '../../i18n'
import { useEffect, useState } from 'react'
import { useBackLayer } from '../useBackLayer'
import { addUserPortion, correctNutrition, removeUserPortion, resetNutrition, scaledYield, scaleIngredients } from '../../lib/foodEdits'
import { kcalFromMacros } from '../../lib/foodLog'
import { eu, fmt0, fmt1, fmtE, fromEnergy, parseNum, roundE } from '../../lib/format'
import type { FoodItem } from '../../lib/types'
import { useStore } from '../../store/useStore'
import { useUI } from '../../store/useUI'
import { IconBack, IconTrash } from '../icons'

const save = (food: FoodItem, toast: string) => {
  useStore.getState().saveFood(food)
  useUI.getState().showToast(toast)
}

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
          className="field !py-1.5"
          placeholder={t('e.g. slice')}
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          aria-label={t('Unit name')}
          autoFocus
        />
        <span className="text-label text-muted">=</span>
        <input
          className="field !w-20 !py-1.5 text-right tabular-nums"
          inputMode="decimal"
          placeholder="30"
          value={grams}
          onChange={(e) => setGrams(e.target.value)}
          aria-label={t('Grams per unit')}
        />
        <span className="text-label text-muted">g</span>
        <button type="submit" className="btn btn-primary !px-3 !py-1.5" disabled={!valid}>
          {t('Add')}
        </button>
      </form>
      {(food.userPortions?.length ?? 0) > 0 && (
        <ul className="divide-y divide-line text-body">
          {food.userPortions!.map((p) => (
            <li key={p.label} className="flex items-center justify-between py-1.5">
              <span>
                1 {p.label} = {fmt1(p.grams)} g
              </span>
              <button
                className="p-1 text-muted"
                aria-label={t('Remove unit {name}', { name: p.label })}
                onClick={() => save(removeUserPortion(food, p.label), t('Unit “{name}” removed', { name: p.label }))}
              >
                <IconTrash width={16} height={16} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="text-label text-muted">{t('Your units stay when the product is loaded again from Open Food Facts.')}</p>
      <button className="btn w-full" onClick={onDone}>
        {t('Done')}
      </button>
    </section>
  )
}

/** "Edit nutrition": correct the values per 100 g; the original stays for "Reset". */
export function NutritionPanel({ food, onDone }: { food: FoodItem; onDone(): void }) {
  const n = food.per100g ?? { calories: null, protein: null, carbs: null, fat: null }
  const s = (v: number | null | undefined) => (v == null ? '' : String(v))
  const [v, setV] = useState({ calories: s(n.calories == null ? null : roundE(n.calories)), protein: s(n.protein), carbs: s(n.carbs), fat: s(n.fat) })
  const num = (k: keyof typeof v) => parseNum(v[k]) ?? 0
  const macroKcal = kcalFromMacros(num('protein'), num('carbs'), num('fat'))
  const fields = [
    ['protein', t('Protein'), '!text-protein'],
    ['carbs', t('Carbs'), '!text-carbs'],
    ['fat', t('Fat'), '!text-fat'],
    ['calories', eu(), ''],
  ] as const
  const orig = food.originalNutrition?.per100g
  return (
    <section className="mx-4 mt-4 space-y-3 rounded-card bg-surface-2 p-4" aria-label={t('Edit nutrition')}>
      <h4 className="font-semibold">
        Edit nutrition <span className="text-label font-normal text-muted">per 100 g</span>
      </h4>
      <div className="grid grid-cols-4 gap-2">
        {fields.map(([k, label, cls]) => (
          <label key={k} className="block">
            <span className={`mb-1 block text-label text-muted ${cls}`}>{label}</span>
            <input
              className="field text-right tabular-nums"
              inputMode="decimal"
              value={v[k]}
              aria-label={t('{name} per 100 g', { name: label })}
              placeholder={k === 'calories' ? String(roundE(macroKcal)) : '0'}
              onChange={(e) => setV({ ...v, [k]: e.target.value })}
            />
          </label>
        ))}
      </div>
      {orig && (
        <p className="text-label text-muted">
          {t('Original:')} {fmtE(orig.calories)} {eu()} · {fmt1(orig.protein)} {t('P')} · {fmt1(orig.carbs)} {t('C')} · {fmt1(orig.fat)} {t('F')}
        </p>
      )}
      <div className="grid grid-cols-2 gap-2">
        <button className="btn" onClick={onDone}>
          {t('Cancel')}
        </button>
        <button
          className="btn btn-primary"
          onClick={() => {
            save(
              correctNutrition(food, {
                calories: parseNum(v.calories) != null ? Math.round(fromEnergy(parseNum(v.calories)!)) : macroKcal,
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
      <button className="underline underline-offset-2" onClick={() => save(resetNutrition(food), t('Original nutrition restored'))}>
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
            <button
              key={f}
              role="radio"
              aria-checked={factor === f && !custom}
              onClick={() => {
                setFactor(f)
                setCustom('')
              }}
              className={`rounded-full px-2.5 py-1 text-label tabular-nums ${factor === f && !custom ? 'chip-selected' : 'bg-surface-2'}`}
            >
              ×{f.toLocaleString(locale())}
            </button>
          ))}
          <input
            className="field !w-14 !px-2 !py-1 text-center text-label"
            inputMode="decimal"
            placeholder="×"
            aria-label={t('Custom batch size')}
            value={custom}
            onChange={(e) => {
              setCustom(e.target.value)
              const n = parseNum(e.target.value)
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
        <button className="rounded-full p-2" onClick={onClose} aria-label={t('Close prepare mode')}>
          <IconBack />
        </button>
        <h3 className="flex-1 truncate pr-10 text-center text-section font-semibold">{name}</h3>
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
