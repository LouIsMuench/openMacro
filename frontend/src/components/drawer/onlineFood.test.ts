import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { FoodItem } from '../../lib/types'
import { useStore, whenHydrated } from '../../store/useStore'
import { cacheOnlineFood } from './onlineFood'

const food = (id: string, barcode?: string): FoodItem => ({ id, name: id, logCount: 0, lastLogged: '2026-11-01', barcode, source: 'openfoodfacts' })

describe('cacheOnlineFood', () => {
  const saveFood = vi.fn()
  beforeEach(async () => {
    await whenHydrated(useStore)
    saveFood.mockReset()
    useStore.setState({ saveFood, foods: [food('catalog-1', '4001234567890')] })
  })

  it('saves as a refreshed product copy and returns the catalog item with that barcode', () => {
    const hit = food('off-1', '4001234567890')
    expect(cacheOnlineFood(hit).id).toBe('catalog-1')
    expect(saveFood).toHaveBeenCalledWith(hit, { refresh: true })
  })

  it('refresh: false saves like an edit (no options)', () => {
    const hit = food('ai-1')
    expect(cacheOnlineFood(hit, { refresh: false })).toBe(hit)
    expect(saveFood).toHaveBeenCalledWith(hit, undefined)
  })

  it('returns the food itself when its barcode is not found', () => {
    const hit = food('off-2', '999')
    expect(cacheOnlineFood(hit)).toBe(hit)
  })
})
