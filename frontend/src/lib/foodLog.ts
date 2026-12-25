import { mergeRefreshedFood } from './foodEdits'
import { isPartialDay } from './cleaning'
import type { AppData } from './appState'
import { emptyDay } from './appState'
import type { DayLog, FoodItem, FoodLogEntry, ISODate, Nutrients, Portion } from './types'
import { locale, t } from '../i18n'
import { fromEnergy, parseNum } from './format'
import { normName } from './text'

/** Pure food-log operations. Every mutation re-derives the affected days' calorie/macro totals. */

export type MacroTotals = { calories: number; protein: number; carbs: number; fat: number }

const round1 = (v: number) => Math.round(v * 10) / 10
const NUTRIENT_KEYS = ['calories', 'protein', 'carbs', 'fat', 'alcohol', 'fiber'] as const
/** Nutrients of a food without values (a fresh object each time). */
const noNutrients = (): Nutrients => ({ calories: null, protein: null, carbs: null, fat: null })

/** Atwater estimate used by Quick Add: 4 kcal/g protein & carbs, 9 kcal/g fat. */
export function kcalFromMacros(protein: number, carbs: number, fat: number): number {
  return Math.round(4 * (protein || 0) + 4 * (carbs || 0) + 9 * (fat || 0))
}

export function nutrientsForGrams(per100g: Nutrients, grams: number): Nutrients {
  const f = grams / 100
  const out = {} as Nutrients
  for (const k of NUTRIENT_KEYS) {
    const v = per100g[k]
    if (v !== undefined) out[k] = v == null ? null : round1(v * f)
  }
  return out
}

export function sumNutrients(entries: Pick<FoodLogEntry, keyof MacroTotals>[]): MacroTotals {
  const t: MacroTotals = { calories: 0, protein: 0, carbs: 0, fat: 0 }
  for (const e of entries) {
    t.calories += e.calories ?? 0
    t.protein += e.protein ?? 0
    t.carbs += e.carbs ?? 0
    t.fat += e.fat ?? 0
  }
  return { calories: Math.round(t.calories), protein: round1(t.protein), carbs: round1(t.carbs), fat: round1(t.fat) }
}

/**
 * Logged amount in grams. Import semantics: `servingWeightG` is the weight of ONE serving unit,
 * so the amount is `servingQty × servingWeightG` (e.g. "g | 210 | 1" = 210 g, "serving | 2 | 40" = 80 g).
 * `null` for entries without a weight (Quick Add).
 */
export function entryGrams(e: Pick<FoodLogEntry, 'servingQty' | 'servingWeightG'>): number | null {
  if (!e.servingWeightG || e.servingWeightG <= 0) return null
  return Math.round(e.servingWeightG * (e.servingQty && e.servingQty > 0 ? e.servingQty : 1) * 10) / 10
}

/** Quick adds (imported "Quick Add" rows carry a dummy 1 × 100 g serving) are edited by kcal, not grams. */
export const isGramEditable = (e: FoodLogEntry) => entryGrams(e) != null && e.foodName.toLowerCase() !== 'quick add'

export const hourOf = (time: string | null | undefined): number => (time ? Number(time.slice(0, 2)) : 12)
export const hourToTime = (h: number) => `${String(h).padStart(2, '0')}:00`

export function groupByHour(entries: FoodLogEntry[]): Map<number, FoodLogEntry[]> {
  const m = new Map<number, FoodLogEntry[]>()
  for (const e of [...entries].sort((a, b) => (a.time ?? '').localeCompare(b.time ?? ''))) {
    const h = hourOf(e.time)
    m.set(h, [...(m.get(h) ?? []), e])
  }
  return m
}

/** Index of logs by date (the store keeps a flat array). */
export function logsByDate(logs: FoodLogEntry[]): Map<ISODate, FoodLogEntry[]> {
  const m = new Map<ISODate, FoodLogEntry[]>()
  for (const e of logs) {
    const list = m.get(e.date)
    if (list) list.push(e)
    else m.set(e.date, [e])
  }
  return m
}

// ---------------------------------------------------------------- entry factories

export const GRAMS: Portion = { label: 'g', grams: 1 }

/** Display label for a unit ("serving" / "portion" / German "Portion" → "serving"). */
export function portionLabel(label: string): string {
  const l = label.trim()
  return /^(serving|portion)$/i.test(l) ? t('serving') : l
}

/** Units a food can be logged in: grams first, then its own portions (deduplicated by label). */
export function portionsFor(food: Pick<FoodItem, 'portions' | 'defaultServing' | 'userPortions'>): Portion[] {
  const out: Portion[] = [GRAMS]
  const add = (p: Portion | undefined) => {
    if (p && p.grams > 0 && !out.some((o) => o.label === p.label)) out.push(p)
  }
  for (const p of food.portions ?? []) add(p)
  for (const p of food.userPortions ?? []) add(p)
  // Older catalog items only know their default serving (total grams / qty = unit weight).
  const d = food.defaultServing
  if (d?.label && d.qty && d.qty > 0) add({ label: d.label, grams: Math.round((d.grams / d.qty) * 1000) / 1000 })
  return out
}

/** Initial amount + unit when a food is put on the plate: its default serving, or grams. */
export function defaultAmount(food: Pick<FoodItem, 'portions' | 'defaultServing' | 'userPortions'>): { amount: number; portion: Portion } {
  const d = food.defaultServing
  const p = d?.label ? portionsFor(food).find((x) => x.label === d.label) : undefined
  if (d && p && p.label !== 'g' && d.qty && d.qty > 0) return { amount: d.qty, portion: p }
  return { amount: d?.grams ?? 100, portion: GRAMS }
}

/**
 * Amount + unit the food page opens with: as last time when this food was logged before (its unit kept, e.g.
 * servings), otherwise grams – the default serving's weight, or 100 g (ml for a drink served in ml).
 */
export function startAmount(
  food: Pick<FoodItem, 'portions' | 'defaultServing' | 'userPortions'>,
  last: { qty: number; portion: Portion } | null,
): { amount: number; portion: Portion } {
  if (last) return { amount: last.qty, portion: last.portion }
  const usual = defaultAmount(food)
  if (usual.portion.label === 'ml') return usual // a drink stays in ml
  const g = food.defaultServing?.grams
  return { amount: g && g > 0 ? Math.round(g * 10) / 10 : 100, portion: GRAMS }
}

/**
 * Weight of an amount in another unit, for showing beside it ("1 serving" → "75 g"; "ml" for a food that has
 * millilitres). `null` when the unit already is g or ml.
 */
export function amountWeight(
  food: Pick<FoodItem, 'portions' | 'defaultServing' | 'userPortions'>,
  qty: number,
  portion: Portion,
): { value: number; unit: 'g' | 'ml' } | null {
  if (portion.label === 'g' || portion.label === 'ml') return null
  const grams = qty * portion.grams
  const ml = portionsFor(food).find((p) => p.label === 'ml')
  return ml ? { value: Math.round(grams / ml.grams), unit: 'ml' } : { value: Math.round(grams), unit: 'g' }
}

/**
 * "As last time": the amount of the most recent entry of this food (matched by id or name; latest date, then time).
 * Null when that entry has no amount or its unit is not one the food knows.
 */
export function lastAmount(
  logs: Pick<FoodLogEntry, 'foodId' | 'foodName' | 'date' | 'time' | 'servingQty' | 'servingSize'>[],
  food: Pick<FoodItem, 'id' | 'name' | 'portions' | 'defaultServing' | 'userPortions'>,
): { qty: number; portion: Portion } | null {
  let best: (typeof logs)[number] | null = null
  for (const e of logs) {
    if (e.foodId !== food.id && e.foodName !== food.name) continue
    if (!best || e.date > best.date || (e.date === best.date && (e.time ?? '') > (best.time ?? ''))) best = e
  }
  if (!best?.servingQty) return null
  const p = portionsFor(food).find((u) => u.label === (best.servingSize ?? 'g'))
  return p ? { qty: best.servingQty, portion: p } : null
}

/**
 * Units of the food editor as stored: named rows with a weight (grams are implicit, so "g" is dropped), then "ml"
 * with the density when the food is a liquid.
 */
export function editorPortions(units: { label: string; grams: string }[], liquid: boolean, density: string): Portion[] {
  const portions: Portion[] = units
    .map((u) => ({ label: u.label.trim(), grams: parseNum(u.grams) ?? 0 }))
    .filter((u) => u.label && u.label !== 'g' && u.grams > 0)
  if (liquid && (parseNum(density) ?? 0) > 0) portions.push({ label: 'ml', grams: parseNum(density)! })
  return portions
}

/**
 * Default serving of a food from the editor: the one it had (`before`), as long as its unit is still there; otherwise
 * one of the first unit (250 of "ml"), or 100 g. A plain 100 g is no choice of its own: a unit added later replaces it.
 */
export function defaultServingFor(portions: Portion[], before?: Pick<FoodItem, 'portions' | 'defaultServing'>): NonNullable<FoodItem['defaultServing']> {
  const d = before?.defaultServing
  if (d) {
    const unit = portions.find((p) => p.label === d.label)
    if (unit && d.qty) return { ...d, grams: d.qty * unit.grams }
    const removed = before.portions?.some((p) => p.label === d.label)
    const plain = (d.label ?? 'g') === 'g' && d.grams === 100
    if (!removed && !plain) return d
  }
  const first = portions[0]
  return first
    ? { label: first.label, qty: first.label === 'ml' ? 250 : 1, grams: first.label === 'ml' ? 250 * first.grams : first.grams }
    : { label: 'g', qty: 100, grams: 100 }
}

/** "200 g", "9 ml", "2 serving (75 g)" — how an entry's amount is shown. */
export function formatEntryAmount(e: Pick<FoodLogEntry, 'servingSize' | 'servingQty' | 'servingWeightG'>): string | null {
  const grams = entryGrams(e)
  if (grams == null) return null
  const qty = e.servingQty ?? 1
  const fmt = (n: number) => (Math.round(n * 10) / 10).toLocaleString(locale())
  const label = e.servingSize ? portionLabel(e.servingSize) : 'g'
  if (label === 'g') return `${fmt(grams)} g`
  if (label === 'ml') return `${fmt(qty)} ml`
  return `${fmt(qty)} ${label} (${fmt(grams)} g)`
}

/** Re-expresses an entry in another unit: total grams = qty × unit weight, nutrients scale accordingly. */
export function setEntryPortion(e: FoodLogEntry, qty: number, portion: Portion): FoodLogEntry {
  const grams = qty * portion.grams
  if (!(grams > 0)) return e
  const scaled = scaleEntry(e, grams)
  return { ...scaled, servingSize: portion.label, servingQty: qty, servingWeightG: portion.grams }
}

/**
 * "× 2", "÷ 3" on a quick entry: its four numbers, scaled from the values it was opened with. Grams stay whole
 * tenths like typed macros; the calories follow only when they were typed by hand (otherwise 4P + 4C + 9F does it).
 */
export function scaleQuickValues<T extends { calories: number; protein: number; carbs: number; fat: number }>(base: T, factor: number): T {
  const g = (v: number) => Math.round(v * factor * 10) / 10
  return { ...base, calories: base.calories * factor, protein: g(base.protein), carbs: g(base.carbs), fat: g(base.fat) }
}

/** Scales a per-100 g micronutrient map; values keep 3 decimals (µg-level nutrients stay meaningful). */
export function scaleMicros(micros: Record<string, number> | undefined, factor: number): Record<string, number> {
  const out: Record<string, number> = {}
  for (const [k, v] of Object.entries(micros ?? {})) out[k] = Math.round(v * factor * 1000) / 1000
  return out
}

/** Logs `amount` units of `portion` (default: grams) of a food. */
export function entryFromFood(food: FoodItem, amount: number, date: ISODate, time: string, id: string, portion: Portion = GRAMS): FoodLogEntry {
  const { core: n, micros } = foodAtGrams(food, amount * portion.grams)
  return {
    id,
    foodId: food.id,
    date,
    time,
    foodName: food.name,
    servingSize: portion.label,
    servingQty: amount,
    servingWeightG: portion.grams,
    calories: n.calories ?? null,
    protein: n.protein ?? null,
    carbs: n.carbs ?? null,
    fat: n.fat ?? null,
    alcohol: n.alcohol ?? null,
    fiber: n.fiber ?? null,
    micros,
  }
}

export interface QuickAddInput {
  calories: number
  protein?: number
  carbs?: number
  fat?: number
  name?: string
}

export function quickAddEntry(q: QuickAddInput, date: ISODate, time: string, id: string): FoodLogEntry {
  return {
    id,
    date,
    time,
    foodName: q.name?.trim() || 'Quick Add',
    servingSize: null,
    servingQty: null,
    servingWeightG: null,
    calories: Math.round(q.calories),
    protein: q.protein ?? 0,
    carbs: q.carbs ?? 0,
    fat: q.fat ?? 0,
    micros: {},
  }
}

/** Re-weighs an entry to `grams` total: unit weight is kept, qty and all nutrients (incl. micros) scale. */
export function scaleEntry(e: FoodLogEntry, grams: number): FoodLogEntry {
  const current = entryGrams(e)
  if (current == null || grams <= 0) return e
  const f = grams / current
  const scaled: FoodLogEntry = { ...e, servingQty: Math.round((grams / e.servingWeightG!) * 1000) / 1000, micros: scaleMicros(e.micros, f) }
  for (const k of NUTRIENT_KEYS) {
    const v = e[k]
    if (v != null) scaled[k] = k === 'calories' ? Math.round(v * f) : round1(v * f)
  }
  return scaled
}

// ---------------------------------------------------------------- AppData mutations

/** Sets each date's calories/macros to the sum of its food logs. */
export function recomputeDays(data: AppData, dates: Iterable<ISODate>): AppData {
  const days = { ...data.days }
  let startDate = data.startDate
  for (const date of new Set(dates)) {
    const logs = data.foodLogs.filter((l) => l.date === date)
    const t = sumNutrients(logs)
    const has = logs.length > 0
    const prev = days[date] ?? emptyDay(date)
    const day: DayLog = {
      ...prev,
      calories: has ? t.calories : null,
      protein: has ? t.protein : null,
      carbs: has ? t.carbs : null,
      fat: has ? t.fat : null,
      isPartial: has && isPartialDay(t.calories),
    }
    // The day's energy now comes from the entries, so it is no longer a health import (it must not be overwritten
    // by the next sync, lib/healthImport).
    if (prev.sources?.calories) {
      const { calories: _, ...rest } = prev.sources
      if (Object.keys(rest).length) day.sources = rest
      else delete day.sources
    }
    days[date] = day
    if (!startDate || date < startDate) startDate = date
  }
  return { ...data, days, startDate }
}

/**
 * Days that have food entries but no day totals get their totals from the entries. Imports (a food-log CSV without
 * matching daily totals in the workbook, or a merge) could leave such days, and charts and the expenditure model
 * only read the day totals. Idempotent; returns the same object when nothing is missing.
 */
export function fillMissingTotals(data: AppData): AppData {
  const dates = new Set(data.foodLogs.filter((l) => data.days[l.date]?.calories == null).map((l) => l.date))
  return dates.size ? recomputeDays(data, dates) : data
}

function bumpUsage(foods: FoodItem[], entries: FoodLogEntry[]): FoodItem[] {
  const byId = new Map<string, number>()
  for (const e of entries) {
    const key = findFoodFor(e, foods)?.id
    if (key) byId.set(key, (byId.get(key) ?? 0) + 1)
  }
  if (!byId.size) return foods
  const last = entries.reduce((a, e) => (e.date > a ? e.date : a), '')
  return foods.map((f) => (byId.has(f.id) ? { ...f, logCount: f.logCount + byId.get(f.id)!, lastLogged: f.lastLogged > last ? f.lastLogged : last } : f))
}

export function addLogs(data: AppData, entries: FoodLogEntry[], now = Date.now()): AppData {
  if (!entries.length) return data
  const next = { ...data, foodLogs: [...data.foodLogs, ...entries], foods: bumpUsage(data.foods, entries), updatedAt: now }
  return recomputeDays(
    next,
    entries.map((e) => e.date),
  )
}

export function updateLog(data: AppData, id: string, update: (e: FoodLogEntry) => FoodLogEntry, now = Date.now()): AppData {
  const old = data.foodLogs.find((l) => l.id === id)
  if (!old) return data
  const changed = update(old)
  const next = { ...data, foodLogs: data.foodLogs.map((l) => (l.id === id ? changed : l)), updatedAt: now }
  return recomputeDays(next, [old.date, changed.date])
}

/** Moves entries to another date and/or hour (`time` undefined keeps each entry's time). */
export function moveLogs(data: AppData, ids: string[], date: ISODate, time?: string, now = Date.now()): AppData {
  const set = new Set(ids)
  const touched: ISODate[] = [date]
  const foodLogs = data.foodLogs.map((l) => {
    if (!set.has(l.id)) return l
    touched.push(l.date)
    return { ...l, date, time: time ?? l.time }
  })
  return recomputeDays({ ...data, foodLogs, updatedAt: now }, touched)
}

/** Duplicates entries onto `date` (and `time`, if given). `newId` must return unique ids. */
export function copyLogs(data: AppData, ids: string[], date: ISODate, time: string | undefined, newId: () => string, now = Date.now()): AppData {
  const set = new Set(ids)
  const copies = data.foodLogs.filter((l) => set.has(l.id)).map((l) => ({ ...l, id: newId(), date, time: time ?? l.time }))
  return addLogs(data, copies, now)
}

/**
 * Copies entries onto several days at once (each day gets its own copies, `time` as in `copyLogs`). With
 * `removeSource` the originals are taken out afterwards: "move" to several days. One recompute for all touched days.
 */
export function copyLogsToDates(
  data: AppData,
  ids: string[],
  dates: ISODate[],
  time: string | undefined,
  newId: () => string,
  { removeSource = false } = {},
  now = Date.now(),
): AppData {
  const set = new Set(ids)
  const sources = data.foodLogs.filter((l) => set.has(l.id))
  const targets = [...new Set(dates)]
  if (!sources.length || !targets.length) return data
  const copies = targets.flatMap((date) => sources.map((l) => ({ ...l, id: newId(), date, time: time ?? l.time })))
  const next = addLogs(data, copies, now)
  return removeSource ? deleteLogs(next, ids, now) : next
}

export function deleteLogs(data: AppData, ids: string[], now = Date.now()): AppData {
  const set = new Set(ids)
  const touched = data.foodLogs.filter((l) => set.has(l.id)).map((l) => l.date)
  if (!touched.length) return data
  return recomputeDays({ ...data, foodLogs: data.foodLogs.filter((l) => !set.has(l.id)), updatedAt: now }, touched)
}

/** Inserts or replaces a catalog item (matched by id, then by barcode). */
/** `refresh`: `food` is a fresh copy from a product source (scan / online search), not your edit. */
export function upsertFood(data: AppData, food: FoodItem, now = Date.now(), { refresh = false } = {}): AppData {
  const idx = data.foods.findIndex((f) => f.id === food.id || (!!food.barcode && f.barcode === food.barcode))
  // Same item saved again (edit) → replace; a fresh copy of a product → refresh, keeping your units and corrections.
  const foods =
    idx >= 0
      ? data.foods.map((f, i) => (i !== idx ? f : f.id === food.id && !refresh ? { ...f, ...food, logCount: f.logCount } : mergeRefreshedFood(f, food)))
      : [...data.foods, food]
  return { ...data, foods, updatedAt: now }
}

// ---------------------------------------------------------------- catalog

type FoodRef = { foodId?: string | null; foodName: string }

/**
 * The catalog food of a log entry (or anything with a food id and a name): the food with its id, else the first
 * food (quick-add pseudo items excluded) whose normalised name matches.
 */
export function findFoodFor(entry: FoodRef, catalog: FoodItem[]): FoodItem | undefined {
  const byId = entry.foodId ? catalog.find((f) => f.id === entry.foodId) : undefined
  if (byId) return byId
  const key = normName(entry.foodName)
  return catalog.find((f) => !f.isQuickAdd && normName(f.name) === key)
}

/** `findFoodFor` for many entries against one catalog that does not change meanwhile (indexes it once). */
export function foodMatcher(catalog: FoodItem[]): (entry: FoodRef) => FoodItem | undefined {
  const byId = new Map<string, FoodItem>()
  const byName = new Map<string, FoodItem>()
  for (const f of catalog) {
    if (!byId.has(f.id)) byId.set(f.id, f)
    const key = normName(f.name)
    if (!f.isQuickAdd && !byName.has(key)) byName.set(key, f)
  }
  return (e) => (e.foodId ? byId.get(e.foodId) : undefined) ?? byName.get(normName(e.foodName))
}

/** Token search over name/brand/barcode; most-used foods first. Quick-add pseudo items are hidden. */
export function searchFoods(foods: FoodItem[], query: string, limit = 50): FoodItem[] {
  const tokens = normName(query).split(' ').filter(Boolean)
  return foods
    .filter((f) => !f.isQuickAdd && f.per100g)
    .filter((f) => {
      if (!tokens.length) return true
      const hay = normName(`${f.name} ${f.brand ?? ''} ${f.barcode ?? ''}`)
      return tokens.every((t) => hay.includes(t))
    })
    .sort(
      (a, b) =>
        Number(!!b.favorite) - Number(!!a.favorite) || b.logCount - a.logCount || b.lastLogged.localeCompare(a.lastLogged) || a.name.localeCompare(b.name),
    )
    .slice(0, limit)
}

export type RecipeIngredient = { food: FoodItem; grams: number; qty?: number; unit?: string }

/**
 * Builds a recipe food: nutrients summed over ingredients, normalized per 100 g of the finished dish.
 * `servings` splits the whole dish into equal servings (the recipe's "serving" unit).
 */
export function buildRecipe(
  id: string,
  name: string,
  ingredients: RecipeIngredient[],
  { cookedWeightG, servings = 1, today }: { cookedWeightG?: number; servings?: number; today: ISODate },
): FoodItem {
  const totals = sumNutrients(ingredients.map(({ food, grams }) => ({ ...noNutrients(), ...(food.per100g ? nutrientsForGrams(food.per100g, grams) : {}) })))
  const rawWeight = ingredients.reduce((a, i) => a + i.grams, 0)
  const weight = cookedWeightG && cookedWeightG > 0 ? cookedWeightG : rawWeight
  const f = weight > 0 ? 100 / weight : 0
  const n = servings > 0 ? servings : 1
  const servingG = Math.round((weight / n) * 10) / 10
  // Fiber and micronutrients: summed over ingredients, then per 100 g of the finished dish.
  const fiber = ingredients.reduce((a, { food, grams }) => a + ((food.per100g?.fiber ?? 0) * grams) / 100, 0)
  const micros: Record<string, number> = {}
  for (const { food, grams } of ingredients) {
    for (const [k, v] of Object.entries(scaleMicros(food.micros100g, grams / 100))) micros[k] = (micros[k] ?? 0) + v
  }
  return {
    id,
    name: name.trim(),
    source: 'recipe',
    logCount: 0,
    lastLogged: today,
    per100g: {
      calories: Math.round(totals.calories * f),
      protein: round1(totals.protein * f),
      carbs: round1(totals.carbs * f),
      fat: round1(totals.fat * f),
      fiber: round1(fiber * f),
    },
    micros100g: scaleMicros(micros, f),
    defaultServing: { label: 'serving', qty: 1, grams: servingG },
    portions: [{ label: 'serving', grams: servingG }],
    ingredients: ingredients.map(({ food, grams, qty, unit }) => ({ foodId: food.id, name: food.name, grams, ...(qty != null && unit ? { qty, unit } : {}) })),
    recipeServings: n,
    recipeWeightG: Math.round(weight * 10) / 10,
  }
}

/** Total weight of a recipe (falls back to the sum of its ingredients for older recipes). */
export const recipeWeight = (r: Pick<FoodItem, 'recipeWeightG' | 'ingredients' | 'defaultServing'>): number =>
  r.recipeWeightG ?? (r.ingredients?.reduce((a, i) => a + i.grams, 0) || r.defaultServing?.grams || 0)

/**
 * "Explode": the ingredients that make up `grams` of a recipe, each scaled to that share of the dish.
 * Ingredients no longer in the catalog are reported in `missing`.
 */
export function explodeRecipe(recipe: FoodItem, grams: number, catalog: FoodItem[]): { items: { food: FoodItem; grams: number }[]; missing: string[] } {
  const total = recipeWeight(recipe)
  const factor = total > 0 ? grams / total : 0
  const items: { food: FoodItem; grams: number }[] = []
  const missing: string[] = []
  for (const i of recipe.ingredients ?? []) {
    const food = catalog.find((f) => f.id === i.foodId)
    if (food) items.push({ food, grams: Math.round(i.grams * factor * 10) / 10 })
    else missing.push(i.name)
  }
  return { items, missing }
}

/** "To Custom": a plain custom food with the recipe's nutrition, detached from its ingredients. */
export function recipeToCustom(recipe: FoodItem, id: string, today: ISODate): FoodItem {
  const { ingredients: _i, recipeServings: _s, recipeWeightG: _w, ...rest } = recipe
  return { ...rest, id, source: 'custom', logCount: 0, lastLogged: today, favorite: false }
}

/** "Duplicate": an independent copy (no barcode, since the catalog merges by barcode). */
export function duplicateFood(food: FoodItem, id: string, today: ISODate): FoodItem {
  const { barcode: _b, ...rest } = food
  return {
    ...rest,
    id,
    name: `${food.name} (copy)`,
    logCount: 0,
    lastLogged: today,
    favorite: false,
    ...(food.source === 'openfoodfacts' ? { source: 'custom' as const } : {}),
  }
}

/** Plain-text summary for sharing a food or recipe (nutrition per 100 g, recipe ingredients). */
export function foodShareText(food: FoodItem): string {
  const r = (v: number | null | undefined) => Math.round(v ?? 0)
  const lines = [`${food.name}${food.brand ? ` (${food.brand})` : ''}`]
  const n = food.per100g
  if (n) lines.push(`Per 100 g: ${r(n.calories)} kcal · ${r(n.protein)} g protein · ${r(n.fat)} g fat · ${r(n.carbs)} g carbs`)
  if (food.ingredients?.length) {
    const servings = food.recipeServings ?? 1
    lines.push('', `Ingredients (${servings} ${servings === 1 ? 'serving' : 'servings'}):`, ...food.ingredients.map((i) => `- ${i.name}: ${r(i.grams)} g`))
  }
  return lines.join('\n')
}

/** Removes a catalog item. Logged entries keep their own copy of the nutrients and stay untouched. */
export function removeFood(data: AppData, id: string, now = Date.now()): AppData {
  return { ...data, foods: data.foods.filter((f) => f.id !== id), updatedAt: now }
}

/** Everything a food contributes at a given amount: core nutrients plus scaled micronutrients. */
export function foodAtGrams(food: Pick<FoodItem, 'per100g' | 'micros100g'>, grams: number): { core: Nutrients; micros: Record<string, number> } {
  const core = food.per100g ? nutrientsForGrams(food.per100g, grams) : noNutrients()
  return { core, micros: scaleMicros(food.micros100g, grams / 100) }
}

/**
 * Share of the food's energy from protein / fat / carbs (4 / 9 / 4 kcal per g), in whole percent.
 * Relative to the stated calories, falling back to the macro sum.
 */
export function calorieShares(n: Pick<Nutrients, 'calories' | 'protein' | 'fat' | 'carbs'>): { protein: number; fat: number; carbs: number } {
  const p = 4 * (n.protein ?? 0),
    f = 9 * (n.fat ?? 0),
    c = 4 * (n.carbs ?? 0)
  const total = n.calories && n.calories > 0 ? n.calories : p + f + c
  if (total <= 0) return { protein: 0, fat: 0, carbs: 0 }
  return { protein: Math.round((p / total) * 100), fat: Math.round((f / total) * 100), carbs: Math.round((c / total) * 100) }
}

/** One-tap amounts under the amount field: grams/ml in round steps, other units in portions. */
export function quickAmounts(unitLabel: string): number[] {
  return unitLabel === 'g' || unitLabel === 'ml' ? [50, 100, 150, 200, 250] : [0.5, 1, 1.5, 2, 3]
}

// ---------------------------------------------------------------- plate, amount input, food forms

/** Values of a quick entry (calories and macros typed directly, no food). */
export interface QuickLine {
  name: string
  calories: number
  protein: number
  carbs: number
  fat: number
}

/** A line on the plate: a food with its amount as typed and its unit, or a quick entry (`quick`, no food). */
export interface PlateLine {
  food?: FoodItem
  amount: string
  portion: Portion
  quick?: QuickLine
}

/** Grams of a plate line (amount as typed × unit weight; an unreadable amount counts as 0). */
export const plateGrams = (i: PlateLine) => (parseNum(i.amount) ?? 0) * i.portion.grams

/** Energy and macros of one plate line. */
export const itemNutrients = (i: PlateLine) =>
  i.quick
    ? { calories: i.quick.calories, protein: i.quick.protein, carbs: i.quick.carbs, fat: i.quick.fat }
    : nutrientsForGrams(i.food!.per100g!, plateGrams(i))

export const plateNutrients = (items: PlateLine[]) => sumNutrients(items.map(itemNutrients))

/** A line can be logged: a quick entry with values, or a food with an amount above zero. */
export const itemValid = (i: PlateLine) => (i.quick ? i.quick.calories > 0 || i.quick.protein + i.quick.carbs + i.quick.fat > 0 : plateGrams(i) > 0)

/** The journal entry a plate line becomes. */
export function plateEntry(i: PlateLine, date: ISODate, time: string, id: string): FoodLogEntry {
  return i.quick ? quickAddEntry(i.quick, date, time, id) : entryFromFood(i.food!, parseNum(i.amount)!, date, time, id, i.portion)
}

/** Start values of a new food made from a journal entry (see `prefillFromEntry`). */
export interface EntryPrefill {
  name: string
  per100g: { calories: number; protein: number; carbs: number; fat: number }
  portions: Portion[]
}

/**
 * A journal entry without a food as the start of a new food ("Save as a food"): with a weight, the values per
 * 100 g; without one, the entry's values as they are and one unit "serving = 100 g".
 */
export function prefillFromEntry(e: FoodLogEntry): EntryPrefill {
  const grams = entryGrams(e)
  const k = grams && grams > 0 ? 100 / grams : 1
  const name = e.foodName.trim().toLowerCase() === 'quick add' ? '' : e.foodName
  const unit = grams && e.servingSize && e.servingSize !== 'g' && e.servingWeightG ? { label: e.servingSize, grams: e.servingWeightG } : null
  return {
    name,
    per100g: {
      calories: Math.round((e.calories ?? 0) * k),
      protein: round1((e.protein ?? 0) * k),
      carbs: round1((e.carbs ?? 0) * k),
      fat: round1((e.fat ?? 0) * k),
    },
    portions: grams && grams > 0 ? (unit ? [unit] : []) : [{ label: 'serving', grams: 100 }],
  }
}

const wholeUnit = (p: Pick<Portion, 'label'>) => p.label === 'g' || p.label === 'ml'

/** How a unit is shown next to an amount ("g", "ml", "serving", "slice"). */
export const unitText = (label: string) => (label === 'g' ? 'g' : portionLabel(label))

/** New amount in another unit with the same total weight (2 servings of 37.5 g → 75 g), rounded sensibly. */
export function convertAmount(amount: string, from: Portion, to: Portion): string {
  const grams = (parseNum(amount) ?? 0) * from.grams
  const q = grams > 0 ? grams / to.grams : to.label === 'g' ? 100 : 1
  return String(wholeUnit(to) ? Math.round(q) : Math.round(q * 10) / 10)
}

/**
 * Calories of a form: the typed energy (in the chosen unit kcal / kJ, stored as kcal), else 4P + 4C + 9F.
 * `typed` is the already parsed field, `null` when nothing was typed. `round` rounds the typed value to whole kcal.
 */
export function caloriesFromInput(typed: number | null, protein: number, carbs: number, fat: number, { round = true }: { round?: boolean } = {}): number {
  if (typed == null) return kcalFromMacros(protein, carbs, fat)
  return round ? Math.round(fromEnergy(typed)) : fromEnergy(typed)
}

/** An editable ingredient line of a recipe: amount as typed and its unit. */
export interface RecipeLine {
  key: string
  food: FoodItem
  amount: string
  portion: Portion
}

/** Restores the editable ingredient list of an existing recipe from the catalog. */
export function restoreItems(recipe: FoodItem | undefined, catalog: FoodItem[], newId: () => string): { items: RecipeLine[]; missing: string[] } {
  const items: RecipeLine[] = []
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
