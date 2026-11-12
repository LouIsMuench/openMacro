import {
  LABEL_NUMBER_FIELDS,
  type LabelField,
  type LabelResult,
  PARSE_UNITS,
  type ParseItem,
  type ParseResult,
  type ParseUnit,
  type PlanMeal,
  type PlanResult,
  type SuggestPart,
  type SuggestResult,
  type Suggestion,
} from './schemas'
import { plausibleEstimate } from './plausibility'

/**
 * Every AI answer passes one of these before anything reaches the app: types, ranges and lengths are checked,
 * texts are cut, lists are limited. Unknown extra fields are dropped. Missing required structure → not ok.
 */
export type Valid<T> = { ok: true; value: T } | { ok: false; reason: string }

export const MAX_TEXT = 80
export const MAX_REASON = 140
export const MAX_PARSE_ITEMS = 20
export const MAX_ALTERNATIVES = 4
export const MAX_SUGGESTIONS = 3
export const MAX_PARTS = 5
export const MAX_PART_GRAMS = 2000
/** New foods (not in the sent list) per combination. */
export const MAX_NEW_PER_SUGGESTION = 2

type Obj = Record<string, unknown>
const isObj = (x: unknown): x is Obj => !!x && typeof x === 'object' && !Array.isArray(x)
const num = (x: unknown): number | null => (typeof x === 'number' && Number.isFinite(x) ? x : null)
const text = (x: unknown, max = MAX_TEXT): string | null => {
  if (typeof x !== 'string') return null
  const t = x.replace(/\s+/g, ' ').trim()
  return t ? t.slice(0, max) : null
}
const r1 = (v: number) => Math.round(v * 10) / 10

export function validatePing(json: unknown): Valid<{ ok: boolean }> {
  return isObj(json) && typeof json.ok === 'boolean' ? { ok: true, value: { ok: json.ok } } : { ok: false, reason: 'ok missing' }
}

/** F1: items with a name; amounts > 0 or null; known units; up to four alternatives; hour 0–23 or null. */
export function validateParse(json: unknown): Valid<ParseResult> {
  if (!isObj(json) || !Array.isArray(json.items)) return { ok: false, reason: 'items missing' }
  const items: ParseItem[] = []
  for (const raw of json.items) {
    if (!isObj(raw)) continue
    const name = text(raw.name)
    if (!name) continue
    const q = num(raw.quantity)
    const unit = PARSE_UNITS.includes(raw.unit as ParseUnit) ? (raw.unit as ParseUnit) : null
    const alternatives = (Array.isArray(raw.alternatives) ? raw.alternatives : [])
      .map((a) => text(a))
      .filter((a): a is string => !!a && a.toLowerCase() !== name.toLowerCase())
      .slice(0, MAX_ALTERNATIVES)
    items.push({ name, quantity: q != null && q > 0 ? q : null, unit, alternatives })
    if (items.length === MAX_PARSE_ITEMS) break
  }
  const h = num(json.hourHint)
  const hourHint = h != null && Number.isInteger(h) && h >= 0 && h <= 23 ? h : null
  return { ok: true, value: { hourHint, items } }
}

const LABEL_FIELDS: readonly LabelField[] = [...LABEL_NUMBER_FIELDS, 'name', 'brand', 'servingSize']

/**
 * F2: values per 100 g / 100 ml (finite numbers or null; negatives are kept so the plausibility check can name
 * them). Energy missing but kJ given → kcal = kJ ÷ 4.184. `basis` per 100 ml marks a liquid.
 */
export function validateLabel(json: unknown): Valid<LabelResult> {
  if (!isObj(json)) return { ok: false, reason: 'not an object' }
  if (!LABEL_NUMBER_FIELDS.some((f) => f in json)) return { ok: false, reason: 'no nutrition fields' }
  const values = Object.fromEntries(LABEL_NUMBER_FIELDS.map((f) => [f, num(json[f]) == null ? null : r1(num(json[f])!)])) as Record<
    (typeof LABEL_NUMBER_FIELDS)[number],
    number | null
  >
  if (values.kcal == null && values.kj != null) values.kcal = Math.round(values.kj / 4.184)
  const s = json.servingSize
  const amount = isObj(s) ? num(s.amount) : null
  const servingSize =
    isObj(s) && amount != null && amount > 0 && (s.unit === 'g' || s.unit === 'ml') ? { amount: r1(amount), unit: s.unit as 'g' | 'ml' } : null
  const uncertain = (Array.isArray(json.uncertain) ? json.uncertain : []).filter((f): f is LabelField => LABEL_FIELDS.includes(f as LabelField))
  return {
    ok: true,
    value: {
      ...values,
      name: text(json.name),
      brand: text(json.brand),
      basis: json.basis === 'per100ml' ? 'per100ml' : 'per100g',
      servingSize,
      uncertain: [...new Set(uncertain)],
    },
  }
}

/** True when the photo answer has at least one nutrition value (else: "No nutrition table found"). */
export const hasNutrition = (l: LabelResult) => (['kcal', 'protein', 'carbs', 'fat'] as const).some((f) => l[f] != null)

/**
 * Parts of one combination: a sent candidate (known id), or a new food (no known id, a name, an amount; at most
 * two per combination) with an estimate per 100 g that passed the plausibility check, else without estimate.
 * Amounts ≤ 0 or above 2,000 g are dropped; at most five parts.
 */
function validateParts(raw: unknown, candidateIds: ReadonlySet<string>): SuggestPart[] {
  if (!Array.isArray(raw)) return []
  const parts: SuggestPart[] = []
  let fresh = 0
  for (const p of raw) {
    if (!isObj(p)) continue
    const grams = num(p.grams) ?? 0
    if (!(grams > 0 && grams <= MAX_PART_GRAMS)) continue
    const id = typeof p.id === 'string' ? p.id : ''
    if (id && candidateIds.has(id)) {
      parts.push({ id, grams: Math.round(grams) })
    } else {
      const name = text(p.name)
      if (!name || fresh >= MAX_NEW_PER_SUGGESTION) continue
      fresh++
      let estimate: SuggestPart['estimate'] = null
      if (isObj(p.estimate)) {
        const e = { kcal: num(p.estimate.kcal), protein: num(p.estimate.protein), fat: num(p.estimate.fat), carbs: num(p.estimate.carbs) }
        if (e.kcal != null && e.protein != null && e.fat != null && e.carbs != null) {
          const v = { kcal: r1(e.kcal), protein: r1(e.protein), fat: r1(e.fat), carbs: r1(e.carbs) }
          if (plausibleEstimate(v)) estimate = v
        }
      }
      parts.push({ id: '', name, grams: Math.round(grams), estimate })
    }
    if (parts.length === MAX_PARTS) break
  }
  return parts
}

/**
 * F3: up to three suggestions with up to five parts each (see `validateParts`); a suggestion without a valid
 * part is dropped.
 */
export function validateSuggestions(json: unknown, candidateIds: ReadonlySet<string>): Valid<SuggestResult> {
  if (!isObj(json) || !Array.isArray(json.suggestions)) return { ok: false, reason: 'suggestions missing' }
  const suggestions: Suggestion[] = []
  for (const raw of json.suggestions) {
    if (!isObj(raw)) continue
    const parts = validateParts(raw.parts, candidateIds)
    if (!parts.length) continue
    suggestions.push({ title: text(raw.title) ?? '', reason: text(raw.reason, MAX_REASON) ?? '', parts })
    if (suggestions.length === MAX_SUGGESTIONS) break
  }
  return { ok: true, value: { suggestions } }
}

/** F3 day plan: one combination per asked slot (each slot once, unknown slots dropped), in the order of the slots. */
export function validatePlan(json: unknown, candidateIds: ReadonlySet<string>, slotIds: readonly string[]): Valid<PlanResult> {
  if (!isObj(json) || !Array.isArray(json.meals)) return { ok: false, reason: 'meals missing' }
  const bySlot = new Map<string, PlanMeal>()
  for (const raw of json.meals) {
    if (!isObj(raw) || typeof raw.slot !== 'string' || !slotIds.includes(raw.slot) || bySlot.has(raw.slot)) continue
    const parts = validateParts(raw.parts, candidateIds)
    if (!parts.length) continue
    bySlot.set(raw.slot, { slot: raw.slot, title: text(raw.title) ?? '', reason: text(raw.reason, MAX_REASON) ?? '', parts })
  }
  return { ok: true, value: { meals: slotIds.flatMap((id) => bySlot.get(id) ?? []) } }
}
