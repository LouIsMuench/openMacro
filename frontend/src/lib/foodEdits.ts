import type { AppData } from './appState'
import type { FoodItem, Nutrients, Portion } from './types'

/**
 * Phase 6: your own changes to catalog foods – extra units, corrected nutrition (with the original kept for
 * "Reset"), recipe scaling, and merging duplicates. They survive re-fetching a product from Open Food Facts.
 */

// ---------------------------------------------------------------- 6.1 own units

const RESERVED = new Set(['g'])

/** Adds or replaces one of your own units ("1 slice = 30 g"). Labels are matched case-insensitively. */
export function addUserPortion(food: FoodItem, portion: Portion): FoodItem {
  const label = portion.label.trim()
  if (!label || RESERVED.has(label.toLowerCase()) || !(portion.grams > 0)) return food
  const same = (p: Portion) => p.label.toLowerCase() === label.toLowerCase()
  return { ...food, userPortions: [...(food.userPortions ?? []).filter((p) => !same(p)), { label, grams: Math.round(portion.grams * 1000) / 1000 }] }
}

export function removeUserPortion(food: FoodItem, label: string): FoodItem {
  const rest = (food.userPortions ?? []).filter((p) => p.label !== label)
  // `undefined` (not a missing key), so saving the edit over the stored food removes the field.
  return { ...food, userPortions: rest.length ? rest : undefined }
}

// ---------------------------------------------------------------- 6.2 nutrition corrections

export const isEdited = (food: Pick<FoodItem, 'originalNutrition'>) => food.originalNutrition != null

/**
 * Corrects the nutrition per 100 g (e.g. a wrong Open Food Facts entry). The first correction keeps the
 * original values, so "Reset" can restore them; later corrections keep that first original.
 */
export function correctNutrition(food: FoodItem, per100g: Partial<Nutrients>): FoodItem {
  const current = food.per100g ?? { calories: null, protein: null, carbs: null, fat: null }
  const next = { ...current, ...per100g }
  const original = food.originalNutrition ?? { per100g: current }
  if (JSON.stringify(next) === JSON.stringify(original.per100g)) return resetNutrition(food)
  return { ...food, per100g: next, originalNutrition: original }
}

export function resetNutrition(food: FoodItem): FoodItem {
  if (!food.originalNutrition) return food
  return { ...food, per100g: food.originalNutrition.per100g, originalNutrition: undefined }
}

/**
 * A fresh copy of a product (barcode scan, online search) arrives for a food that is already in the catalog:
 * the product data is refreshed, but your own units, corrections, favorite and usage stay.
 * With corrections, the fresh values become the new "original" and your corrected values stay in effect.
 */
export function mergeRefreshedFood(existing: FoodItem, incoming: FoodItem): FoodItem {
  const merged: FoodItem = { ...existing, ...incoming, id: existing.id, logCount: existing.logCount }
  if (existing.userPortions && !incoming.userPortions) merged.userPortions = existing.userPortions
  if (existing.favorite && incoming.favorite == null) merged.favorite = existing.favorite
  if (existing.originalNutrition && !incoming.originalNutrition) {
    merged.originalNutrition = { per100g: incoming.per100g ?? existing.originalNutrition.per100g }
    merged.per100g = existing.per100g
  }
  return merged
}

// ---------------------------------------------------------------- 6.3 recipe scaling

export type Ingredient = NonNullable<FoodItem['ingredients']>[number]

const roundAmount = (v: number) => (v >= 100 ? Math.round(v) : v >= 10 ? Math.round(v * 2) / 2 : Math.round(v * 10) / 10)

/** Ingredient amounts for `factor` × the recipe (for cooking a half or double batch). */
export function scaleIngredients(ingredients: Ingredient[], factor: number): Ingredient[] {
  if (!(factor > 0)) return ingredients
  return ingredients.map((i) => ({
    ...i,
    grams: roundAmount(i.grams * factor),
    ...(i.qty != null ? { qty: roundAmount(i.qty * factor) } : {}),
  }))
}

/** Servings and total weight of a scaled batch. */
export function scaledYield(food: Pick<FoodItem, 'recipeServings' | 'recipeWeightG'>, factor: number): { servings: number | null; weightG: number | null } {
  return {
    servings: food.recipeServings ? Math.round(food.recipeServings * factor * 10) / 10 : null,
    weightG: food.recipeWeightG ? Math.round(food.recipeWeightG * factor) : null,
  }
}

// ---------------------------------------------------------------- 6.5 catalog management

const norm = (s: string | undefined) => (s ?? '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim()

/** Groups of foods that look like the same thing (same name and brand), most used first in each group. */
export function findDuplicates(foods: FoodItem[]): FoodItem[][] {
  const groups = new Map<string, FoodItem[]>()
  for (const f of foods) {
    if (f.isQuickAdd) continue
    const key = `${norm(f.name)}|${norm(f.brand)}|${f.source === 'recipe' ? 'r' : 'f'}`
    groups.set(key, [...(groups.get(key) ?? []), f])
  }
  return [...groups.values()].filter((g) => g.length > 1).map((g) => [...g].sort((a, b) => b.logCount - a.logCount))
}

/**
 * Merges `dropId` into `keepId`: logged entries, saved meals and recipe ingredients that pointed at the dropped
 * food now point at the kept one; usage counts add up; your units are combined. Logged values are unchanged.
 */
export function mergeFoods(data: AppData, keepId: string, dropId: string, now = Date.now()): AppData {
  const keep = data.foods.find((f) => f.id === keepId)
  const drop = data.foods.find((f) => f.id === dropId)
  if (!keep || !drop || keepId === dropId) return data
  let merged: FoodItem = {
    ...keep,
    logCount: keep.logCount + drop.logCount,
    lastLogged: keep.lastLogged > drop.lastLogged ? keep.lastLogged : drop.lastLogged,
    favorite: keep.favorite || drop.favorite || undefined,
    barcode: keep.barcode ?? drop.barcode,
  }
  for (const p of drop.userPortions ?? [])
    if (!merged.userPortions?.some((x) => x.label.toLowerCase() === p.label.toLowerCase())) merged = addUserPortion(merged, p)
  if (!merged.favorite) delete merged.favorite
  if (!merged.barcode) delete merged.barcode
  return {
    ...data,
    foods: data.foods
      .filter((f) => f.id !== dropId)
      .map((f) => {
        if (f.id === keepId) return merged
        if (!f.ingredients?.some((i) => i.foodId === dropId)) return f
        return { ...f, ingredients: f.ingredients.map((i) => (i.foodId === dropId ? { ...i, foodId: keepId, name: merged.name } : i)) }
      }),
    foodLogs: data.foodLogs.map((l) => (l.foodId === dropId ? { ...l, foodId: keepId } : l)),
    meals: data.meals.map((m) =>
      m.items.some((i) => i.foodId === dropId)
        ? { ...m, items: m.items.map((i) => (i.foodId === dropId ? { ...i, foodId: keepId, name: merged.name } : i)) }
        : m,
    ),
    updatedAt: now,
  }
}

/** Deletes several catalog items at once (logged entries keep their values). */
export function removeFoods(data: AppData, ids: string[], now = Date.now()): AppData {
  const drop = new Set(ids)
  return { ...data, foods: data.foods.filter((f) => !drop.has(f.id)), meals: data.meals, updatedAt: now }
}
