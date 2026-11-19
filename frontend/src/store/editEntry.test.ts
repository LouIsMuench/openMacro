import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { entryFromFood } from '../lib/foodLog'
import type { FoodItem } from '../lib/types'
import { editEntry, entryFood } from './editEntry'
import { useStore } from './useStore'
import { useUI } from './useUI'

const food = (id: string, name: string, extra: Partial<FoodItem> = {}): FoodItem => ({
  id,
  name,
  logCount: 0,
  lastLogged: '2026-11-01',
  per100g: { calories: 380, protein: 13, carbs: 60, fat: 7 },
  ...extra,
})
const oats = food('f-oats', 'Haferflocken Kölln')

describe('entryFood (the catalog food a journal entry opens)', () => {
  it('id first, then the same food as "as usual": name ignoring case, accents and spaces, no quick-add items', () => {
    const quick = food('q', 'Haferflocken Kolln', { isQuickAdd: true })
    const catalog = [quick, oats]
    const entry = (foodName: string, foodId?: string) => ({ ...entryFromFood(oats, 50, '2026-11-04', '08:00', 'e'), foodId, foodName })
    expect(entryFood(entry('Skyr', 'f-oats'), catalog)?.id).toBe('f-oats')
    expect(entryFood(entry('Haferflocken Kölln'), catalog)?.id).toBe('f-oats')
    expect(entryFood(entry('  haferflocken   kolln '), catalog)?.id).toBe('f-oats')
    expect(entryFood(entry('Unknown'), catalog)).toBeUndefined()
  })

  it('a tap on an entry whose name differs only in case and accents opens the food page in edit mode', () => {
    useStore.setState({ foods: [oats] })
    useUI.getState().set({ editEntryId: null, drawerEditEntryId: null })
    const e = { ...entryFromFood(oats, 50, '2026-11-04', '18:30', 'e1'), foodId: undefined, foodName: 'HAFERFLOCKEN KOLLN' }
    editEntry(e)
    expect(useUI.getState()).toMatchObject({ drawerEditEntryId: 'e1', editEntryId: null, drawerHour: 18, selectedDate: '2026-11-04' })
  })
})
