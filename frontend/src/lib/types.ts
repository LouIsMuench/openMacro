/** ISO calendar date, `YYYY-MM-DD`. */
export type ISODate = string

/** One row of the contiguous daily grid. `null` always means "not recorded". */
export interface DayLog {
  date: ISODate
  scaleWeight: number | null
  fatPercent?: number | null
  steps: number | null
  calories: number | null
  protein: number | null
  carbs: number | null
  fat: number | null
  /** 0 < calories < 800: excluded from expenditure updates unless `markedComplete`. */
  isPartial: boolean
  markedComplete?: boolean
  /** User says the day is incomplete (e.g. unlogged meal): never feeds the expenditure model. */
  markedIncomplete?: boolean
  /** A line of your own about the day (illness, travel, a salty meal) – shown in the journal and at the weigh-in. */
  note?: string
  /** Water in ml (optional tracking, More → Water). */
  waterMl?: number | null
  /** Reference values contained in an imported export (only present for imported data). */
  mfTrendWeight?: number | null
  mfExpenditure?: number | null
  /**
   * Values imported from a health store (Health Connect / CSV) or from OpenGym. Absent = entered by hand
   * (or imported from a file); a manual edit removes the marker, so imports never overwrite your own values.
   */
  sources?: Partial<Record<HealthField, ImportSource>>
  /** Single weigh-ins of the day with their time (lib/weighIns); `scaleWeight` is the day value picked from them. */
  weighIns?: WeighIn[]
  /** Strength training that day, imported from OpenGym (all sessions of the day added up). */
  workoutSummary?: WorkoutSummary
}

/** One weigh-in of a day (lib/weighIns). */
export interface WeighIn {
  /** Local time of day 'HH:MM', null when unknown. */
  at: string | null
  kg: number
  /** Where it came from; absent = entered by hand. */
  src?: ImportSource
}

/** Where an imported day value came from (see DayLog.sources). */
export type ImportSource = 'health' | 'opengym'

export interface WorkoutSummary {
  sessions: number
  /** Total weight × reps in kg (null when the source has no volume, e.g. Health Connect). */
  volumeKg: number | null
  durationSeconds: number | null
  exercisesCount: number | null
  muscleGroups: string[]
  /** Kinds of training as the health store names them ("strengthTraining", "running", …); health only. */
  kinds?: string[]
  /** Energy burned as recorded by the source (kcal), when it has one; health only. */
  energyKcal?: number | null
  /** 'opengym': the openGym backup file (has volume); 'health': Health Connect / Apple Health. */
  source: 'opengym' | 'health'
}

/** Day fields a health store can fill. */
export type HealthField = 'scaleWeight' | 'fatPercent' | 'steps' | 'calories'

export interface Nutrients {
  calories: number | null
  protein: number | null
  carbs: number | null
  fat: number | null
  alcohol?: number | null
  fiber?: number | null
}

export interface FoodLogEntry extends Nutrients {
  id: string
  /** Catalog item this entry was logged from (absent for imported logs and quick adds). */
  foodId?: string
  date: ISODate
  /** `HH:MM`, 24h. */
  time: string | null
  foodName: string
  servingSize: string | null
  servingQty: number | null
  servingWeightG: number | null
  /** Any further nutrient columns, keyed by their export header (e.g. `"Sodium (mg)"`). */
  micros: Record<string, number>
}

/** A unit an amount can be logged in: `grams` is the weight of ONE unit (the "Serving Weight" column of spreadsheet exports). */
export interface Portion {
  label: string
  grams: number
}

export interface FoodItem {
  id: string
  name: string
  logCount: number
  lastLogged: ISODate
  isQuickAdd?: boolean
  barcode?: string
  brand?: string
  source?: 'imported' | 'custom' | 'recipe' | 'openfoodfacts'
  per100g?: Nutrients
  /** Further nutrients per 100 g, keyed like FoodLogEntry.micros (e.g. "Sodium (mg)"). */
  micros100g?: Record<string, number>
  defaultServing?: { label: string | null; qty: number | null; grams: number }
  /** Selectable units besides grams, e.g. { label: "Scheibe", grams: 37.5 } or { label: "ml", grams: 0.92 }. */
  portions?: Portion[]
  /** Recipes only: ingredients the per-100 g values were computed from (qty + unit as entered, for editing). */
  ingredients?: { foodId: string; name: string; grams: number; qty?: number; unit?: string }[]
  /** Recipes only: number of servings the whole recipe makes, and its total (cooked) weight. */
  recipeServings?: number
  recipeWeightG?: number
  /** Pinned to the top of the catalog search. */
  favorite?: boolean
  /** Your own units ("1 slice = 30 g"), kept when the product is re-fetched from Open Food Facts. */
  userPortions?: Portion[]
  /** Set when you corrected the nutrition: the values before the first correction ("Reset"). */
  originalNutrition?: { per100g: Nutrients }
  /** Recipes only: preparation steps. */
  recipeSteps?: string[]
  /** Nutrition per 100 g was estimated by the AI ("What fits?") and not read from a label or a database. */
  estimated?: boolean
}

/** One food of a saved meal, with the amount and unit it was saved with. */
export interface MealItem {
  foodId: string
  /** Name at save time (shown if the food was deleted from the catalog). */
  name: string
  qty: number
  /** Unit label ("g", "ml", "serving" …) and the weight of one unit in grams. */
  unit: string
  unitGrams: number
}

/** A group of foods logged together again and again ("Breakfast", "Protein shake"). */
export interface SavedMeal {
  id: string
  name: string
  items: MealItem[]
  logCount: number
  lastLogged: ISODate | null
  /** Hour it was last logged at (for suggestions by time of day). */
  lastHour?: number
  favorite?: boolean
}

export interface SeedMeta {
  generatedAt?: string
  sources: string[]
  cutoffDate: ISODate | null
  startDate: ISODate
  endDate: ISODate
  dayCount: number
  foodLogCount: number
  foodCount: number
  stepsNulled?: number
  partialDays?: number
}

/** Shape of `local_seed.json` and of the in-browser importer's result. */
export interface ImportedDataset {
  version: 1
  meta: SeedMeta
  days: DayLog[]
  foodLogs: FoodLogEntry[]
  foods: FoodItem[]
}
