import { emptyDay, estimateInitialTdee, type AppData } from './appState'
import { fillMissingTotals, recomputeDays } from './foodLog'
import type { DayLog, FoodItem, ImportedDataset, ISODate } from './types'

/**
 * TrackerApp import that adds to existing data instead of replacing it ("merge").
 *
 * - Days: imported values win field by field where the export has a value; your own values fill gaps
 *   (e.g. a weigh-in logged only in openMacro) and your complete/incomplete marks are kept.
 * - Food log: dates the export has entries for are replaced by the export; every other date keeps your
 *   entries (and their day totals).
 * - Catalog: foods are matched by barcode or name; yours keep their id, favorite and units, new ones are added.
 * - If the export starts earlier, the expenditure model starts from the export's first day.
 */

const norm = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').trim()

export interface MergePreview {
  importedDays: number
  importedEntries: number
  newFoods: number
  /** Days that already had data here and get values from the export. */
  overlapDays: number
  /** Your entries on dates the export replaces. */
  replacedEntries: number
  /** Your entries on other dates, kept as they are. */
  keptEntries: number
  range: [ISODate, ISODate]
}

const hasData = (d: DayLog | undefined) => !!d && (d.scaleWeight != null || d.calories != null || d.steps != null || d.protein != null || d.fatPercent != null)

function matchFood(catalog: FoodItem[], f: FoodItem): FoodItem | undefined {
  return (f.barcode && catalog.find((c) => c.barcode === f.barcode)) || catalog.find((c) => !c.isQuickAdd && norm(c.name) === norm(f.name))
}

export function previewMerge(data: AppData, ds: ImportedDataset): MergePreview {
  const logDates = new Set(ds.foodLogs.map((l) => l.date))
  return {
    importedDays: ds.days.length,
    importedEntries: ds.foodLogs.length,
    newFoods: ds.foods.filter((f) => !matchFood(data.foods, f)).length,
    overlapDays: ds.days.filter((d) => hasData(data.days[d.date])).length,
    replacedEntries: data.foodLogs.filter((l) => logDates.has(l.date)).length,
    keptEntries: data.foodLogs.filter((l) => !logDates.has(l.date)).length,
    range: [ds.meta.startDate, ds.meta.endDate],
  }
}

/** Gives clashing ids a suffix (both openMacro and earlier imports use `mf-…` ids). */
function uniqueIds<T extends { id: string }>(items: T[], taken: Set<string>, tag: string): T[] {
  return items.map((it) => {
    if (!taken.has(it.id)) {
      taken.add(it.id)
      return it
    }
    let n = 2
    while (taken.has(`${it.id}-${tag}${n}`)) n++
    const id = `${it.id}-${tag}${n}`
    taken.add(id)
    return { ...it, id }
  })
}

export function mergeDataset(data: AppData, ds: ImportedDataset, now = Date.now()): AppData {
  // Days: imported non-null values over your values.
  const days = { ...data.days }
  for (const d of ds.days) {
    const local = days[d.date] ?? emptyDay(d.date)
    const imported = Object.fromEntries(Object.entries(d).filter(([, v]) => v != null)) as Partial<DayLog>
    days[d.date] = { ...local, ...imported, markedComplete: local.markedComplete, markedIncomplete: local.markedIncomplete }
    if (local.markedComplete == null) delete days[d.date].markedComplete
    if (local.markedIncomplete == null) delete days[d.date].markedIncomplete
  }

  // Food log: the export replaces the dates it has entries for.
  const logDates = new Set(ds.foodLogs.map((l) => l.date))
  const kept = data.foodLogs.filter((l) => !logDates.has(l.date))
  const imported = uniqueIds(ds.foodLogs, new Set(kept.map((l) => l.id)), 'i')

  // Catalog: match by barcode/name, keep yours, add new ones.
  const foods = [...data.foods]
  const taken = new Set(foods.map((f) => f.id))
  for (const f of ds.foods) {
    const mine = matchFood(foods, f)
    if (mine) {
      const portions = [...(mine.portions ?? [])]
      for (const p of f.portions ?? []) if (!portions.some((x) => x.label === p.label)) portions.push(p)
      const merged: FoodItem = {
        ...mine,
        logCount: Math.max(mine.logCount, f.logCount),
        lastLogged: f.lastLogged > mine.lastLogged ? f.lastLogged : mine.lastLogged,
        per100g: mine.per100g ?? f.per100g,
        micros100g: { ...(f.micros100g ?? {}), ...(mine.micros100g ?? {}) },
        ...(portions.length ? { portions } : {}),
      }
      foods[foods.indexOf(mine)] = merged
    } else foods.push(...uniqueIds([f], taken, 'i'))
  }

  const extendsEarlier = !data.startDate || ds.meta.startDate < data.startDate
  const first = ds.days[0]
  let out: AppData = {
    ...data,
    initialized: true,
    source: data.initialized ? data.source : 'TrackerApp-import',
    startDate: extendsEarlier ? ds.meta.startDate : data.startDate,
    initialTdee: extendsEarlier || data.initialTdee == null ? (first?.mfExpenditure ?? estimateInitialTdee(ds.days)) : data.initialTdee,
    initialTrendWeight: extendsEarlier ? (first?.mfTrendWeight ?? null) : data.initialTrendWeight,
    days,
    foodLogs: [...kept, ...imported],
    foods,
    updatedAt: now,
  }
  // Your entries on dates the export only has daily totals for: totals follow your entries.
  const keptDates = new Set(kept.map((l) => l.date))
  const recompute = ds.days.map((d) => d.date).filter((date) => keptDates.has(date))
  if (recompute.length) out = { ...recomputeDays(out, recompute), updatedAt: now }
  return fillMissingTotals(out)
}
