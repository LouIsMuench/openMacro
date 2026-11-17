import type { NutrientGroup } from '../lib/nutrients'

/** Bar colour of each nutrient group (data colours only). */
export const GROUP_COLOR: Record<NutrientGroup, string> = {
  General: 'var(--color-carbs)',
  Carbohydrates: 'var(--color-carbs)',
  Fats: 'var(--color-fat)',
  Vitamins: 'var(--color-trend)',
  Minerals: 'var(--color-kcal)',
  'Amino Acids': 'var(--color-protein)',
}
