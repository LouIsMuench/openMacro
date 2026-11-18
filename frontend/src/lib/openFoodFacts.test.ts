import { describe, expect, it, vi } from 'vitest'
import {
  barcodeVariants,
  fetchOffProduct,
  findByBarcode,
  isValidGtin,
  OFF_PRODUCT_URL,
  OFF_SEARCH_URL,
  OFF_TIMEOUT_MS,
  parseOffProduct,
  searchOffProducts,
} from './openFoodFacts'
import type { FoodItem } from './types'

const offJson = {
  status: 1,
  product: {
    code: '3017620422003',
    product_name: 'Nutella',
    product_name_de: 'Nutella Nuss-Nougat-Creme',
    brands: 'Ferrero, Nutella',
    serving_quantity: 15,
    serving_size: '15 g',
    nutriments: { 'energy-kcal_100g': 539, proteins_100g: 6.3, carbohydrates_100g: 57.5, fat_100g: 30.9, fiber_100g: '0' },
  },
}

describe('barcodes', () => {
  it('validates GTIN check digits', () => {
    expect(isValidGtin('3017620422003')).toBe(true) // EAN-13
    expect(isValidGtin('3017620422004')).toBe(false)
    expect(isValidGtin('96385074')).toBe(true) // EAN-8
    expect(isValidGtin('036000291452')).toBe(true) // UPC-A
    expect(isValidGtin('12345')).toBe(false)
  })

  it('treats UPC-A and its 0-prefixed EAN-13 as the same product', () => {
    expect(barcodeVariants('036000291452')).toEqual(['036000291452', '0036000291452'])
    const foods = [{ id: 'a', name: 'x', logCount: 0, lastLogged: '', barcode: '0036000291452' }] as FoodItem[]
    expect(findByBarcode(foods, '036000291452')?.id).toBe('a')
    expect(findByBarcode(foods, '3017620422003')).toBeUndefined()
  })

  it('a code without digits matches nothing, not every digit-free barcode', () => {
    const foods = [{ id: 'a', name: 'x', logCount: 0, lastLogged: '', barcode: 'xyz' }] as FoodItem[]
    expect(findByBarcode(foods, 'abc')).toBeUndefined()
    expect(findByBarcode(foods, '')).toBeUndefined()
  })
})

describe('Open Food Facts plausibility', () => {
  const product = (nutriments: object, extra: object = {}) => ({ product: { code: '7', product_name: 'P', nutriments, ...extra } })

  it('rejects products with impossible energy (negative or above ~900 kcal/100 g)', () => {
    expect(parseOffProduct(product({ 'energy-kcal_100g': -5 }), '7', '2026-11-04')).toBeNull()
    expect(parseOffProduct(product({ 'energy-kcal_100g': 1e9 }), '7', '2026-11-04')).toBeNull()
    expect(parseOffProduct(product({ energy_100g: 1e9 }), '7', '2026-11-04')).toBeNull() // via kJ
    expect(parseOffProduct(product({ 'energy-kcal_100g': 900 }), '7', '2026-11-04')!.per100g!.calories).toBe(900) // pure fat
    expect(parseOffProduct(product({ 'energy-kcal_100g': 0 }), '7', '2026-11-04')!.per100g!.calories).toBe(0) // water
    expect(parseOffProduct(product({ 'energy-kcal_100g': 905 }), '7', '2026-11-04')!.per100g!.calories).toBe(905)
    expect(parseOffProduct(product({ 'energy-kcal_100g': 906 }), '7', '2026-11-04')).toBeNull()
    expect(parseOffProduct(product({ 'energy-kcal_100g': 1500, energy_100g: 1e9 }), '7', '2026-11-04')).toBeNull() // kJ also impossible
  })

  it('falls back to kJ when the kcal field is out of range (kJ typed into the kcal field)', () => {
    expect(parseOffProduct(product({ energy_100g: 3700 }), '7', '2026-11-04')!.per100g!.calories).toBe(884) // oil, kJ only
    expect(parseOffProduct(product({ 'energy-kcal_100g': 1500, energy_100g: 1500 }), '7', '2026-11-04')!.per100g!.calories).toBe(359)
  })

  it('caps grams in (100, 101] at 100 (rounding noise)', () => {
    const f = parseOffProduct(product({ 'energy-kcal_100g': 400, carbohydrates_100g: 100.2, fat_100g: 101.5 }), '7', '2026-11-04')!
    expect(f.per100g!.carbs).toBe(100)
    expect(f.per100g!.fat).toBe(0) // above 101 → missing
  })

  it('keeps the scanned barcode when OFF answers with a non-numeric code', async () => {
    const body = { status: 1, product: { code: 'int-42', product_name: 'P', nutriments: { 'energy-kcal_100g': 100 } } }
    const r = await fetchOffProduct('4000000000017', '2026-11-04', vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify(body))))
    expect(r.status === 'found' && r.food.barcode).toBe('4000000000017')
  })

  it('treats macros outside [0, 100] g as missing', () => {
    const f = parseOffProduct(
      product({ 'energy-kcal_100g': 200, proteins_100g: 1e9, carbohydrates_100g: -3, fat_100g: 100, fiber_100g: 102, alcohol_100g: -1 }),
      '7',
      '2026-11-04',
    )!
    expect(f.per100g).toEqual({ calories: 200, protein: 0, carbs: 0, fat: 100, fiber: null, alcohol: null })
  })

  it('ignores implausible serving sizes and keeps sane ones', () => {
    const big = parseOffProduct(product({ 'energy-kcal_100g': 50 }, { serving_quantity: 1e7 }), '7', '2026-11-04')!
    expect(big.defaultServing).toBeUndefined()
    expect(big.portions).toBeUndefined()
    expect(parseOffProduct(product({ 'energy-kcal_100g': 50 }, { serving_quantity: 5000 }), '7', '2026-11-04')!.defaultServing?.grams).toBe(5000)
  })

  it('search keeps a product with a non-numeric code but without a barcode', async () => {
    const body = { products: [{ code: 'abc-1', product_name: 'Hausmarke', nutriments: { 'energy-kcal_100g': 120 } }] }
    const r = await searchOffProducts('hausmarke non-numeric', '2026-11-04', {}, vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify(body))))
    expect(r.status === 'ok' && r.foods.length).toBe(1)
    const food = r.status === 'ok' ? r.foods[0] : undefined
    expect(food?.id).toBe('off-abc-1')
    expect(food?.barcode).toBeUndefined()
  })
})

describe('Open Food Facts', () => {
  it('maps a v2 product to a catalog item (German name preferred)', () => {
    expect(parseOffProduct(offJson, '3017620422003', '2026-11-04')).toEqual({
      id: 'off-3017620422003',
      name: 'Nutella Nuss-Nougat-Creme',
      brand: 'Ferrero',
      barcode: '3017620422003',
      source: 'openfoodfacts',
      logCount: 0,
      lastLogged: '2026-11-04',
      per100g: { calories: 539, protein: 6.3, carbs: 57.5, fat: 30.9, fiber: 0, alcohol: null },
      defaultServing: { label: 'serving', qty: 1, grams: 15 },
      portions: [{ label: 'serving', grams: 15 }],
    })
  })

  it('falls back from kJ and rejects products without energy', () => {
    const kj = { product: { code: '1', product_name: 'X', nutriments: { energy_100g: 418.4 } } }
    expect(parseOffProduct(kj, '1', '2026-11-04')!.per100g!.calories).toBe(100)
    expect(parseOffProduct({ status: 0 }, '1', '2026-11-04')).toBeNull()
    expect(parseOffProduct({ product: { nutriments: {} } }, '1', '2026-11-04')).toBeNull()
  })

  it('full-text search maps, de-duplicates and drops products without energy', async () => {
    const english = { code: '11', product_name: 'Hazelnut spread', nutriments: { 'energy-kcal_100g': 530 } }
    const body = { products: [english, offJson.product, offJson.product, { code: '42', product_name: 'Ohne Nährwerte', nutriments: {} }] }
    const f = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify(body)))
    const r = await searchOffProducts('nutella', '2026-11-04', {}, f)
    expect(r.status === 'ok' && r.foods.map((x) => x.id)).toEqual(['off-3017620422003', 'off-11']) // German name ranked first
    const url = new URL(String(f.mock.calls[0][0]))
    expect(url.origin + url.pathname).toBe(OFF_SEARCH_URL)
    expect(Object.fromEntries(url.searchParams)).toMatchObject({ search_terms: 'nutella', json: '1' })
    expect(url.searchParams.has('cc')).toBe(false) // cc/lc make search.pl return 503
    const fast = { retryDelayMs: 0 }
    const overloaded = vi.fn<typeof fetch>().mockResolvedValue(new Response('', { status: 503 }))
    expect(await searchOffProducts('x1', '2026-11-04', fast, overloaded)).toMatchObject({ status: 'error', error: expect.stringContaining('overloaded') })
    expect(overloaded).toHaveBeenCalledTimes(3) // up to 3 attempts
    // Browser view of a 503 without CORS headers:
    expect(await searchOffProducts('x2', '2026-11-04', fast, vi.fn<typeof fetch>().mockRejectedValue(new TypeError('Failed to fetch')))).toMatchObject({
      status: 'error',
      error: expect.stringContaining('try again'),
    })
  })

  it('ranks products sold in Germany / with a German name first and pages with "load more"', async () => {
    const p = (code: string, extra: object) => ({ code, product_name: `P${code}`, nutriments: { 'energy-kcal_100g': 100 }, ...extra })
    const body = {
      count: 30,
      products: [
        p('1', {}),
        p('2', { countries_tags: ['en:france'] }),
        p('3', { countries_tags: ['en:germany'] }),
        p('4', { product_name_de: 'Vier', countries_tags: ['en:germany'] }),
        p('5', { product_name_de: 'Fünf' }),
      ],
    }
    const f = vi.fn<typeof fetch>().mockImplementation(async () => new Response(JSON.stringify(body)))
    const r = await searchOffProducts('rank me', '2026-11-04', { pageSize: 24 }, f)
    expect(r.status === 'ok' && r.foods.map((x) => x.id)).toEqual(['off-4', 'off-3', 'off-5', 'off-1', 'off-2'])
    expect(r.status === 'ok' && r.more).toBe(true)
    const r2 = await searchOffProducts('rank me', '2026-11-04', { pageSize: 24, page: 2 }, f)
    expect(new URL(String(f.mock.calls[1][0])).searchParams.get('page')).toBe('2')
    expect(r2.status === 'ok' && r2.more).toBe(false)
  })

  it('search retries once after a blip and caches successful results per term', async () => {
    const f = vi
      .fn<typeof fetch>()
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValue(new Response(JSON.stringify({ products: [offJson.product] })))
    const r = await searchOffProducts('Nutella Glas', '2026-11-04', { retryDelayMs: 0 }, f)
    expect(r.status).toBe('ok')
    expect(f).toHaveBeenCalledTimes(2)
    await searchOffProducts('  nutella glas ', '2026-11-04', { retryDelayMs: 0 }, f)
    expect(f).toHaveBeenCalledTimes(2) // served from cache
  })

  it('fetches directly from world.openfoodfacts.org', async () => {
    const f = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify(offJson)))
    const r = await fetchOffProduct('3017620422003', '2026-11-04', f)
    expect(r.status).toBe('found')
    expect(String(f.mock.calls[0][0])).toMatch(new RegExp(`^${OFF_PRODUCT_URL}3017620422003\\.json`))
    expect((await fetchOffProduct('1', '2026-11-04', vi.fn<typeof fetch>().mockResolvedValue(new Response('{}', { status: 404 })))).status).toBe('not_found')
    expect(await fetchOffProduct('1', '2026-11-04', vi.fn<typeof fetch>().mockRejectedValue(new TypeError('offline')))).toEqual({
      status: 'error',
      error: 'offline',
    })
  })
})

describe('Open Food Facts micronutrients', () => {
  it('maps nutriments (g → mg/µg) and derives sodium from salt', () => {
    const json = {
      product: {
        code: '1',
        product_name: 'Müsli',
        nutriments: {
          'energy-kcal_100g': 380,
          'saturated-fat_100g': 1.5,
          sugars_100g: 12,
          salt_100g: 0.5,
          'vitamin-d_100g': 0.0000025,
          iron_100g: 0.0042,
        },
      },
    }
    expect(parseOffProduct(json, '1', '2026-11-05')!.micros100g).toEqual({
      'Saturated Fat (g)': 1.5,
      'Sugars (g)': 12,
      'Iron (mg)': 4.2,
      'Vitamin D (mcg)': 2.5,
      'Sodium (mg)': 200,
    })
  })
})

describe('Open Food Facts units', () => {
  it('drinks sold in ml get an ml unit', () => {
    const json = {
      product: { code: '2', product_name: 'Hafer Drink', product_quantity_unit: 'ml', serving_quantity: 250, nutriments: { 'energy-kcal_100g': 40 } },
    }
    expect(parseOffProduct(json, '2', '2026-11-05')!.portions).toEqual([
      { label: 'serving', grams: 250 },
      { label: 'ml', grams: 1 },
    ])
  })
})

describe('Open Food Facts requests: abort, time limit, retries', () => {
  const okBody = () => new Response(JSON.stringify({ products: [offJson.product] }))
  /** A fetch that never answers on its own; it rejects like the browser once its signal aborts. */
  const hanging = () =>
    vi.fn<typeof fetch>().mockImplementation(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(new DOMException('The operation was aborted.', 'AbortError')))
        }),
    )

  it('passes the signal to fetch; an aborted search says so and sends nothing more', async () => {
    const f = hanging()
    const ctrl = new AbortController()
    const p = searchOffProducts('abort me', '2026-11-04', { signal: ctrl.signal }, f)
    await Promise.resolve()
    expect(f.mock.calls[0][1]?.signal).toBeInstanceOf(AbortSignal)
    ctrl.abort()
    expect(await p).toEqual({ status: 'aborted' })
    expect(f).toHaveBeenCalledTimes(1)
    // Already aborted: no request at all
    expect(await searchOffProducts('abort me', '2026-11-04', { signal: ctrl.signal }, f)).toEqual({ status: 'aborted' })
    expect(f).toHaveBeenCalledTimes(1)
  })

  it('an answer arriving after the abort is not cached', async () => {
    let answer: (r: Response) => void = () => {}
    const late = vi.fn<typeof fetch>().mockImplementation(
      () =>
        new Promise<Response>((r) => {
          answer = r
        }),
    ) // ignores the signal
    const ctrl = new AbortController()
    const p = searchOffProducts('late term', '2026-11-04', { signal: ctrl.signal }, late)
    await Promise.resolve()
    ctrl.abort()
    answer(okBody())
    expect(await p).toEqual({ status: 'aborted' })
    const f = vi.fn<typeof fetch>().mockImplementation(async () => okBody())
    expect((await searchOffProducts('late term', '2026-11-04', {}, f)).status).toBe('ok')
    expect(f).toHaveBeenCalledTimes(1) // asked again: nothing was cached
  })

  it('aborting while a retry waits ends the search without another request', async () => {
    vi.useFakeTimers()
    try {
      const f = vi.fn<typeof fetch>().mockImplementation(async () => new Response('', { status: 503 }))
      const ctrl = new AbortController()
      const p = searchOffProducts('wait abort', '2026-11-04', { signal: ctrl.signal }, f)
      await vi.advanceTimersByTimeAsync(100)
      ctrl.abort()
      expect(await p).toEqual({ status: 'aborted' })
      await vi.advanceTimersByTimeAsync(10_000)
      expect(f).toHaveBeenCalledTimes(1)
    } finally {
      vi.useRealTimers()
    }
  })

  it('each request gives up after the time limit; retries report their progress, the first after 0.8 s', async () => {
    vi.useFakeTimers()
    try {
      const f = hanging()
      const retries: number[] = []
      const p = searchOffProducts('slow', '2026-11-04', { onRetry: (n) => retries.push(n) }, f)
      await vi.advanceTimersByTimeAsync(OFF_TIMEOUT_MS - 1)
      expect(retries).toEqual([])
      await vi.advanceTimersByTimeAsync(1) // first request timed out → retry announced
      expect(retries).toEqual([1])
      await vi.advanceTimersByTimeAsync(799)
      expect(f).toHaveBeenCalledTimes(1)
      await vi.advanceTimersByTimeAsync(1)
      expect(f).toHaveBeenCalledTimes(2)
      await vi.advanceTimersByTimeAsync(60_000)
      expect(await p).toMatchObject({ status: 'error' })
      expect(f).toHaveBeenCalledTimes(3) // still three attempts in total
      expect(retries).toEqual([1, 2])
    } finally {
      vi.useRealTimers()
    }
  })

  it('a barcode lookup takes a signal and has the same time limit', async () => {
    const ctrl = new AbortController()
    const p = fetchOffProduct('3017620422003', '2026-11-04', hanging(), { signal: ctrl.signal })
    await Promise.resolve()
    ctrl.abort()
    expect(await p).toEqual({ status: 'aborted' })
    vi.useFakeTimers()
    try {
      const q = fetchOffProduct('3017620422003', '2026-11-04', hanging())
      await vi.advanceTimersByTimeAsync(OFF_TIMEOUT_MS)
      expect(await q).toMatchObject({ status: 'error' })
    } finally {
      vi.useRealTimers()
    }
  })
})
