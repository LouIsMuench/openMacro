import { findByBarcode } from '../../lib/openFoodFacts'
import type { FoodItem } from '../../lib/types'
import { useStore } from '../../store/useStore'

/**
 * Puts a food from outside the catalog (online hit, AI suggestion) into the catalog and returns the catalog's copy:
 * `saveFood` merges by barcode and keeps id and usage, so the stored item is found again by its barcode (otherwise
 * the food itself is returned). `refresh` (default): a fresh product copy, your own units and corrections stay;
 * `refresh: false` saves it like an edit (WhatFitsSheet for foods that are not from Open Food Facts).
 */
export function cacheOnlineFood(food: FoodItem, { refresh = true }: { refresh?: boolean } = {}): FoodItem {
  useStore.getState().saveFood(food, refresh ? { refresh: true } : undefined)
  return (food.barcode && findByBarcode(useStore.getState().foods, food.barcode)) || food
}
