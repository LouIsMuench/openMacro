import { KJ_PER_KCAL } from './format'
import type { FoodItem, ISODate, Portion } from './types'

/** Public Open Food Facts API — called directly from the browser, no backend involved. */
export const OFF_PRODUCT_URL = 'https://world.openfoodfacts.org/api/v2/product/'
const OFF_FIELDS =
  'code,product_name,product_name_de,product_name_en,generic_name,brands,nutriments,serving_quantity,serving_size,product_quantity_unit,countries_tags'

/** GTIN-8/12/13/14 check digit validation (EAN-13, EAN-8, UPC-A; UPC-E is expanded by scanners). */
export function isValidGtin(code: string): boolean {
  if (!/^\d+$/.test(code) || ![8, 12, 13, 14].includes(code.length)) return false
  const digits = code.split('').map(Number)
  const check = digits.pop()!
  const sum = digits.reverse().reduce((acc, d, i) => acc + d * (i % 2 === 0 ? 3 : 1), 0)
  return (10 - (sum % 10)) % 10 === check
}

/** A UPC-A code and its zero-prefixed EAN-13 form refer to the same product. */
export function barcodeVariants(raw: string): string[] {
  const code = raw.replace(/\D/g, '')
  if (code.length === 12) return [code, `0${code}`]
  if (code.length === 13 && code.startsWith('0')) return [code, code.slice(1)]
  return [code]
}

export function findByBarcode(foods: FoodItem[], raw: string): FoodItem | undefined {
  const variants = new Set(barcodeVariants(raw))
  // A code without digits normalises to '' and would match every digit-free catalog barcode.
  if (variants.has('')) return undefined
  return foods.find((f) => f.barcode && barcodeVariants(f.barcode).some((v) => variants.has(v)))
}

type OffNutriments = Record<string, number | string | undefined>
interface OffResponse {
  status?: number
  product?: {
    code?: string
    product_name?: string
    product_name_de?: string
    product_name_en?: string
    generic_name?: string
    brands?: string
    nutriments?: OffNutriments
    serving_quantity?: number | string
    serving_size?: string
    product_quantity_unit?: string
    countries_tags?: string[]
  }
}

const num = (v: unknown): number | null => {
  const n = typeof v === 'string' ? Number(v) : v
  return typeof n === 'number' && Number.isFinite(n) ? n : null
}
const r1 = (v: number | null) => (v == null ? null : Math.round(v * 10) / 10)

/** Physical limits per 100 g (slack for rounding on labels); values outside are data errors, not food. */
const MAX_KCAL_100G = 905
const MAX_GRAMS_100G = 100
const MAX_SERVING_G = 5000
/** A gram value per 100 g: (100, 101] is rounding noise and capped at 100; below 0 or above 101 is `null` (treated as missing). */
const grams100 = (v: unknown): number | null => {
  const g = num(v)
  if (g == null || g < 0 || g > MAX_GRAMS_100G + 1) return null
  return Math.min(g, MAX_GRAMS_100G)
}
const kcalInRange = (v: number | null): v is number => v != null && v >= 0 && v <= MAX_KCAL_100G

/** Maps an OFF v2 product response to a catalog item. `null` if unknown, without energy data or with impossible energy. */
export function parseOffProduct(json: unknown, barcode: string, today: ISODate): FoodItem | null {
  const res = json as OffResponse
  const p = res?.product
  if (!p || res.status === 0) return null
  const n = p.nutriments ?? {}
  // A kcal field out of range is often the kJ number typed into the wrong field → fall back to energy_100g (kJ).
  const kcalField = num(n['energy-kcal_100g'])
  const kj = num(n.energy_100g)
  const fromKj = kj != null ? kj / KJ_PER_KCAL : null
  const kcal = kcalInRange(kcalField) ? kcalField : kcalInRange(fromKj) ? fromKj : null
  if (kcal == null) return null
  const name = (p.product_name_de || p.product_name || p.product_name_en || p.generic_name || '').trim() || `Produkt ${barcode}`
  const brand = p.brands?.split(',')[0]?.trim() || undefined
  const rawServing = num(p.serving_quantity)
  const servingG = rawServing != null && rawServing > 0 && rawServing <= MAX_SERVING_G ? rawServing : null
  const code = p.code || barcode
  return {
    id: `off-${code}`,
    name,
    brand,
    // Only digits are a barcode; anything else would make `findByBarcode` match unrelated foods.
    // OFF's own code not digits-only → keep the scanned code so a rescan hits the local catalog.
    barcode: /^\d+$/.test(code) ? code : /^\d+$/.test(barcode) ? barcode : undefined,
    source: 'openfoodfacts',
    logCount: 0,
    lastLogged: today,
    per100g: {
      calories: Math.round(kcal),
      protein: r1(grams100(n.proteins_100g)) ?? 0,
      carbs: r1(grams100(n.carbohydrates_100g)) ?? 0,
      fat: r1(grams100(n.fat_100g)) ?? 0,
      fiber: r1(grams100(n.fiber_100g)),
      alcohol: r1(grams100(n.alcohol_100g)),
    },
    ...(servingG ? { defaultServing: { label: 'serving', qty: 1, grams: servingG } } : {}),
    ...offPortions(servingG, p.product_quantity_unit),
    ...offMicros(n),
  }
}

/** Units for an OFF product: its serving and, for drinks sold in ml, millilitres (≈ 1 g/ml). */
function offPortions(servingG: number | null, quantityUnit?: string): { portions?: Portion[] } {
  const portions: Portion[] = []
  if (servingG && servingG > 0) portions.push({ label: 'serving', grams: servingG })
  if (quantityUnit?.toLowerCase() === 'ml') portions.push({ label: 'ml', grams: 1 })
  return portions.length ? { portions } : {}
}

/** OFF nutriment → our nutrient key and factor from OFF's normalized grams (g → mg × 1000, g → µg × 10⁶). */
const OFF_MICROS: [string, string, number][] = [
  ['sugars_100g', 'Sugars (g)', 1],
  ['added-sugars_100g', 'Sugars Added (g)', 1],
  ['starch_100g', 'Starch (g)', 1],
  ['saturated-fat_100g', 'Saturated Fat (g)', 1],
  ['monounsaturated-fat_100g', 'Monounsaturated Fat (g)', 1],
  ['polyunsaturated-fat_100g', 'Polyunsaturated Fat (g)', 1],
  ['trans-fat_100g', 'Trans Fat (g)', 1],
  ['omega-3-fat_100g', 'Omega-3 (g)', 1],
  ['omega-6-fat_100g', 'Omega-6 (g)', 1],
  ['cholesterol_100g', 'Cholesterol (mg)', 1e3],
  ['sodium_100g', 'Sodium (mg)', 1e3],
  ['potassium_100g', 'Potassium (mg)', 1e3],
  ['calcium_100g', 'Calcium (mg)', 1e3],
  ['iron_100g', 'Iron (mg)', 1e3],
  ['magnesium_100g', 'Magnesium (mg)', 1e3],
  ['zinc_100g', 'Zinc (mg)', 1e3],
  ['phosphorus_100g', 'Phosphorus (mg)', 1e3],
  ['vitamin-c_100g', 'Vitamin C (mg)', 1e3],
  ['vitamin-e_100g', 'Vitamin E (mg)', 1e3],
  ['vitamin-b1_100g', 'B1, Thiamine (mg)', 1e3],
  ['vitamin-b2_100g', 'B2, Riboflavin (mg)', 1e3],
  ['vitamin-pp_100g', 'B3, Niacin (mg)', 1e3],
  ['vitamin-b6_100g', 'B6, Pyridoxine (mg)', 1e3],
  ['caffeine_100g', 'Caffeine (mg)', 1e3],
  ['vitamin-a_100g', 'Vitamin A (mcg)', 1e6],
  ['vitamin-d_100g', 'Vitamin D (mcg)', 1e6],
  ['vitamin-k_100g', 'Vitamin K (mcg)', 1e6],
  ['vitamin-b12_100g', 'B12, Cobalamin (mcg)', 1e6],
  ['vitamin-b9_100g', 'Folate (mcg)', 1e6],
  ['selenium_100g', 'Selenium (mcg)', 1e6],
]

function offMicros(n: OffNutriments): { micros100g?: Record<string, number> } {
  const out: Record<string, number> = {}
  for (const [offKey, key, factor] of OFF_MICROS) {
    const v = num(n[offKey])
    if (v != null && v >= 0) out[key] = Math.round(v * factor * 1000) / 1000
  }
  // Salt only: sodium ≈ salt / 2.5.
  if (out['Sodium (mg)'] == null && num(n.salt_100g) != null) out['Sodium (mg)'] = Math.round((num(n.salt_100g)! / 2.5) * 1e6) / 1000
  return Object.keys(out).length ? { micros100g: out } : {}
}

/** `aborted`: the caller cancelled the request (its `signal`); nothing to show. */
export type OffLookup = { status: 'found'; food: FoodItem } | { status: 'not_found' } | { status: 'error'; error: string } | { status: 'aborted' }

/** Full-text product search (CORS-enabled). OFF allows ~10 searches/min → only call on explicit user action. */
export const OFF_SEARCH_URL = 'https://world.openfoodfacts.org/cgi/search.pl'

/** Every Open Food Facts request gives up after this long (a hanging server would otherwise keep the spinner forever). */
export const OFF_TIMEOUT_MS = 8000
const TIMEOUT_ERROR = 'Open Food Facts did not answer in time.'

/**
 * `fetch` with the caller's signal and the time limit. `timedOut` tells a time-out apart from the caller's abort.
 * (A plain timer rather than `AbortSignal.timeout`/`any`: works in older WebViews and with fake timers in tests.)
 */
async function offFetch<T>(
  url: string,
  signal: AbortSignal | undefined,
  fetchImpl: typeof fetch,
  read: (res: Response) => Promise<T>,
): Promise<T | { timedOut: true }> {
  const ctrl = new AbortController()
  let timedOut = false
  const timer = setTimeout(() => {
    timedOut = true
    ctrl.abort()
  }, OFF_TIMEOUT_MS)
  const onAbort = () => ctrl.abort()
  signal?.addEventListener('abort', onAbort)
  try {
    // The body is read under the same signal, so a stalled body times out too.
    return await read(await fetchImpl(url, { headers: { Accept: 'application/json' }, signal: ctrl.signal }))
  } catch (e) {
    if (timedOut && !signal?.aborted) return { timedOut: true }
    throw e
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', onAbort)
  }
}

/** Waits `ms`; resolves early (with `false`) when the signal aborts. */
const pause = (ms: number, signal?: AbortSignal) =>
  new Promise<boolean>((resolve) => {
    if (signal?.aborted) return resolve(false)
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', stop)
      resolve(true)
    }, ms)
    const stop = () => {
      clearTimeout(timer)
      resolve(false)
    }
    signal?.addEventListener('abort', stop, { once: true })
  })

/** `more`: another page of results is available ("Load more"). `aborted`: cancelled by the caller's signal. */
export type OffSearch = { status: 'ok'; foods: FoodItem[]; more: boolean } | { status: 'error'; error: string } | { status: 'aborted' }

/**
 * Relevance for German users, since search.pl can't be filtered by country (`cc`/`lc` → 503):
 * sold in Germany and a German name (2) > one of the two (1) > neither (0). Stable within a rank.
 */
export function germanRank(p: { product_name_de?: string; countries_tags?: string[] } | undefined): number {
  return Number(!!p?.product_name_de?.trim()) + Number(!!p?.countries_tags?.some((c) => c === 'en:germany' || c === 'en:deutschland'))
}

const searchCache = new Map<string, { foods: FoodItem[]; more: boolean }>()

/**
 * search.pl is frequently overloaded (intermittent 503 without CORS headers → TypeError in browsers).
 * Up to `attempts` tries with growing pauses (0.8 s, then 3.2 s; stays far below OFF's ~10 searches/min);
 * successful results are cached per term for the session. `onRetry(n)` is called when retry `n` starts waiting.
 * A `signal` cancels the search (also while a retry waits): the answer is `aborted` and nothing is cached.
 */
export async function searchOffProducts(
  query: string,
  today: ISODate,
  {
    pageSize = 24,
    page = 1,
    retryDelayMs = 800,
    attempts = 3,
    signal,
    onRetry,
  }: { pageSize?: number; page?: number; retryDelayMs?: number; attempts?: number; signal?: AbortSignal; onRetry?(attempt: number): void } = {},
  fetchImpl: typeof fetch = fetch,
): Promise<OffSearch> {
  const key = `${query.trim().toLowerCase()}|${pageSize}|${page}`
  const cached = searchCache.get(key)
  if (cached) return { status: 'ok', ...cached }
  if (signal?.aborted) return { status: 'aborted' }
  let result = await searchOnce(query, today, pageSize, page, fetchImpl, signal)
  for (let i = 1; i < attempts && result.status === 'error' && result.retryable && !signal?.aborted; i++) {
    onRetry?.(i)
    if (!(await pause(retryDelayMs * (i === 1 ? 1 : 4), signal))) break
    result = await searchOnce(query, today, pageSize, page, fetchImpl, signal)
  }
  if (signal?.aborted) return { status: 'aborted' }
  if (result.status === 'ok') searchCache.set(key, { foods: result.foods, more: result.more })
  return result.status === 'ok' ? result : { status: 'error', error: result.error }
}

async function searchOnce(
  query: string,
  today: ISODate,
  pageSize: number,
  page: number,
  fetchImpl: typeof fetch,
  signal?: AbortSignal,
): Promise<{ status: 'ok'; foods: FoodItem[]; more: boolean } | { status: 'error'; error: string; retryable: boolean }> {
  // Note: adding `cc`/`lc` (country/language) makes search.pl answer 503 (verified Nov 2026) — keep it plain.
  const params = new URLSearchParams({
    search_terms: query.trim(),
    search_simple: '1',
    action: 'process',
    json: '1',
    page_size: String(pageSize),
    page: String(page),
    fields: OFF_FIELDS,
  })
  type Body = { products?: OffResponse['product'][]; count?: number | string; page?: number | string }
  try {
    const answer = await offFetch(`${OFF_SEARCH_URL}?${params}`, signal, fetchImpl, async (res) =>
      res.status === 503 || res.status === 429 || !res.ok ? { httpStatus: res.status } : { body: (await res.json()) as Body },
    )
    // A time-out is how an overloaded search.pl often looks: worth another try.
    if ('timedOut' in answer) return { status: 'error', error: TIMEOUT_ERROR, retryable: true }
    if ('httpStatus' in answer)
      return answer.httpStatus === 503 || answer.httpStatus === 429
        ? { status: 'error', error: 'Open Food Facts is overloaded right now – please try again shortly.', retryable: true }
        : { status: 'error', error: `Open Food Facts: HTTP ${answer.httpStatus}`, retryable: false }
    const { body } = answer
    const seen = new Set<string>()
    const products = (body.products ?? []).filter((p) => {
      const code = p?.code ?? ''
      if (!code || seen.has(code)) return false
      seen.add(code)
      return true
    })
    // Sold in Germany / German name first (stable), since the API can't be filtered by country.
    products.sort((a, b) => germanRank(b) - germanRank(a))
    const foods = products.flatMap((p) => {
      const f = parseOffProduct({ product: p }, p!.code!, today)
      return f ? [f] : []
    })
    const count = Number(body.count ?? 0)
    return { status: 'ok', foods, more: page * pageSize < count }
  } catch (e) {
    // OFF's 503 / rate-limit pages carry no CORS headers, so browsers surface them as a bare TypeError.
    return {
      status: 'error',
      retryable: e instanceof TypeError,
      error:
        e instanceof TypeError
          ? 'Open Food Facts is unreachable or busy (max. ~10 searches/minute). Please try again in a minute.'
          : e instanceof Error
            ? e.message
            : String(e),
    }
  }
}

/** Barcode lookup. A `signal` cancels it (`aborted`); after `OFF_TIMEOUT_MS` it gives up with an error. */
export async function fetchOffProduct(
  barcode: string,
  today: ISODate,
  fetchImpl: typeof fetch = fetch,
  { signal }: { signal?: AbortSignal } = {},
): Promise<OffLookup> {
  const code = barcode.replace(/\D/g, '')
  if (signal?.aborted) return { status: 'aborted' }
  try {
    const answer = await offFetch(`${OFF_PRODUCT_URL}${code}.json?fields=${OFF_FIELDS}`, signal, fetchImpl, async (res): Promise<OffLookup> => {
      if (res.status === 404) return { status: 'not_found' }
      if (!res.ok) return { status: 'error', error: `Open Food Facts: HTTP ${res.status}` }
      const food = parseOffProduct(await res.json(), code, today)
      return food ? { status: 'found', food } : { status: 'not_found' }
    })
    if (signal?.aborted) return { status: 'aborted' }
    return 'timedOut' in answer ? { status: 'error', error: TIMEOUT_ERROR } : answer
  } catch (e) {
    if (signal?.aborted) return { status: 'aborted' }
    return { status: 'error', error: e instanceof Error ? e.message : String(e) }
  }
}
