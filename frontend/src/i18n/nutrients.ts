import type { NutrientDef, NutrientGroup } from '../lib/nutrients'
import { getLang } from './index'

/** German names of the micronutrient catalogue (lib/nutrients.ts) and its groups. */
const DE: Record<string, string> = {
  Fiber: 'Ballaststoffe',
  'Water (from food)': 'Wasser (aus Lebensmitteln)',
  Alcohol: 'Alkohol',
  Caffeine: 'Koffein',
  Cholesterol: 'Cholesterin',
  Sugars: 'Zucker',
  'Added Sugars': 'Zugesetzter Zucker',
  Starch: 'Stärke',
  'Saturated Fat': 'Gesättigte Fettsäuren',
  Monounsaturated: 'Einfach ungesättigt',
  Polyunsaturated: 'Mehrfach ungesättigt',
  'Trans Fat': 'Transfette',
  'Omega-3': 'Omega-3',
  'Omega-3 ALA': 'Omega-3 ALA',
  'Omega-3 EPA': 'Omega-3 EPA',
  'Omega-3 DHA': 'Omega-3 DHA',
  'Omega-6': 'Omega-6',
  'Vitamin A': 'Vitamin A',
  'B1 (Thiamine)': 'B1 (Thiamin)',
  'B2 (Riboflavin)': 'B2 (Riboflavin)',
  'B3 (Niacin)': 'B3 (Niacin)',
  'B5 (Pantothenic Acid)': 'B5 (Pantothensäure)',
  B6: 'B6',
  B12: 'B12',
  Folate: 'Folat',
  Choline: 'Cholin',
  'Vitamin C': 'Vitamin C',
  'Vitamin D': 'Vitamin D',
  'Vitamin E': 'Vitamin E',
  'Vitamin K': 'Vitamin K',
  Calcium: 'Calcium',
  Iron: 'Eisen',
  Magnesium: 'Magnesium',
  Phosphorus: 'Phosphor',
  Potassium: 'Kalium',
  Sodium: 'Natrium',
  Zinc: 'Zink',
  Copper: 'Kupfer',
  Manganese: 'Mangan',
  Selenium: 'Selen',
  Leucine: 'Leucin',
  Isoleucine: 'Isoleucin',
  Valine: 'Valin',
  Lysine: 'Lysin',
  Threonine: 'Threonin',
  Tryptophan: 'Tryptophan',
  Histidine: 'Histidin',
  Methionine: 'Methionin',
  Cysteine: 'Cystein',
  Phenylalanine: 'Phenylalanin',
  Tyrosine: 'Tyrosin',
}

const GROUPS_DE: Record<NutrientGroup, string> = {
  General: 'Allgemein',
  Carbohydrates: 'Kohlenhydrate',
  Fats: 'Fette',
  Vitamins: 'Vitamine',
  Minerals: 'Mineralstoffe',
  'Amino Acids': 'Aminosäuren',
}

export const nutrientLabel = (def: Pick<NutrientDef, 'label'>) => (getLang() === 'de' ? (DE[def.label] ?? def.label) : def.label)
export const nutrientGroupLabel = (g: NutrientGroup) => (getLang() === 'de' ? GROUPS_DE[g] : g)

/** For the completeness test. */
export const NUTRIENT_LABELS_DE = DE
