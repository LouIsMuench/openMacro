import {
  LABEL_NUMBER_FIELDS,
  type LabelField,
  type LabelResult,
  PARSE_UNITS,
  type ParseItem,
  type ParseResult,
  type ParseUnit,
  type SuggestResult,
  type Suggestion,
} from './schemas'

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
 * F3: up to three suggestions with up to five parts each. Parts whose id was not sent, or whose amount is ≤ 0 or
 * above 2,000 g, are dropped; a suggestion without a valid part is dropped.
 */
export function validateSuggestions(json: unknown, candidateIds: ReadonlySet<string>): Valid<SuggestResult> {
  if (!isObj(json) || !Array.isArray(json.suggestions)) return { ok: false, reason: 'suggestions missing' }
  const suggestions: Suggestion[] = []
  for (const raw of json.suggestions) {
    if (!isObj(raw) || !Array.isArray(raw.parts)) continue
    const parts = raw.parts
      .filter(isObj)
      .map((p) => ({ id: typeof p.id === 'string' ? p.id : '', grams: num(p.grams) ?? 0 }))
      .filter((p) => candidateIds.has(p.id) && p.grams > 0 && p.grams <= MAX_PART_GRAMS)
      .map((p) => ({ id: p.id, grams: Math.round(p.grams) }))
      .slice(0, MAX_PARTS)
    if (!parts.length) continue
    suggestions.push({ title: text(raw.title) ?? '', reason: text(raw.reason, MAX_REASON) ?? '', parts })
    if (suggestions.length === MAX_SUGGESTIONS) break
  }
  return { ok: true, value: { suggestions } }
}
