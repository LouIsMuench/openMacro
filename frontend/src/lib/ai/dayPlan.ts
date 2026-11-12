/**
 * F3 "Rest of the day" (R42): how many meals are still ahead, at what hour, and how many kcal / macros each
 * gets. Pure; the model only fills the meals with foods. From about 400 kcal left: a plan, below: one small thing.
 */
export const PLAN_MIN_KCAL = 400
/** A planned meal is at least this large, so a small rest means fewer meals. */
export const MIN_MEAL_KCAL = 250

export type SlotId = 'breakfast' | 'lunch' | 'snack' | 'dinner' | 'evening'

export interface PlanSlot {
  slot: SlotId
  hour: number
  kcal: number
  protein: number
  fat: number
  carbs: number
}
export interface DayPlan {
  kind: 'plan' | 'small'
  meals: PlanSlot[]
}

const SLOTS: { slot: SlotId; hour: number; weight: number }[] = [
  { slot: 'breakfast', hour: 8, weight: 0.25 },
  { slot: 'lunch', hour: 12, weight: 0.3 },
  { slot: 'snack', hour: 15, weight: 0.12 },
  { slot: 'dinner', hour: 19, weight: 0.33 },
]

const round10 = (n: number) => Math.round(n / 10) * 10
const clampHour = (h: number) => Math.min(23, Math.max(0, h))

/**
 * @param rest what is left today (negative values count as 0)
 * @param nowHour the current hour 0–23: only meals at or after it are planned
 */
export function planDay(rest: { kcal: number; protein: number; fat: number; carbs: number }, nowHour: number): DayPlan {
  const left = Math.max(0, rest.kcal)
  const hour = clampHour(Math.floor(nowHour))
  const kind = left >= PLAN_MIN_KCAL ? 'plan' : 'small'
  if (left <= 0) return { kind: 'small', meals: [] }

  let slots: { slot: SlotId; hour: number; weight: number }[]
  if (kind === 'small') {
    slots = [{ slot: 'snack', hour: clampHour(hour + 1), weight: 1 }]
  } else {
    slots = SLOTS.filter((s) => s.hour >= hour)
    if (!slots.length) slots = [{ slot: 'evening', hour: clampHour(hour + 1), weight: 1 }]
    // Too little for that many meals: drop the smallest first, keep the order of the day.
    const allowed = Math.max(1, Math.floor(left / MIN_MEAL_KCAL))
    while (slots.length > allowed) {
      const smallest = slots.reduce((m, s) => (s.weight < m.weight ? s : m))
      slots = slots.filter((s) => s !== smallest)
    }
  }

  const total = slots.reduce((a, s) => a + s.weight, 0)
  const sum = round10(left)
  let given = 0
  const meals = slots.map((s, i): PlanSlot => {
    const kcal = i === slots.length - 1 ? sum - given : round10((sum * s.weight) / total)
    given += kcal
    const share = sum > 0 ? kcal / sum : 0
    return {
      slot: s.slot,
      hour: s.hour,
      kcal,
      protein: Math.round(Math.max(0, rest.protein) * share),
      fat: Math.round(Math.max(0, rest.fat) * share),
      carbs: Math.round(Math.max(0, rest.carbs) * share),
    }
  })
  return { kind, meals }
}
