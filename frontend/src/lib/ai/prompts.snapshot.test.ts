import { expect, it } from 'vitest'
import type { Candidate } from './candidates'
import { buildLabelPrompt, buildParsePrompt, buildPlanPrompt, buildSpeechPrompt, buildSuggestPrompt } from './prompts'

/** Every prompt builder's full output for representative inputs: the texts sent to the model stay byte-identical. */
const img = { mediaType: 'image/jpeg' as const, base64: 'AAAA' }
const candidates: Candidate[] = [
  { id: 'f1', name: 'Skyr', per100g: { kcal: 63, p: 11, f: 0.2, c: 4 }, usual: { qty: 1, unit: 'cup', grams: 150 } },
  { id: 'f2', name: 'Haferflocken', per100g: { kcal: 372, p: 13.5, f: 7, c: 58.7 }, usual: { qty: 50, unit: 'g', grams: 50 } },
]
const meals = [
  { slot: 'snack' as const, hour: 9, kcal: 300, protein: 20, fat: 10, carbs: 30 },
  { slot: 'dinner' as const, hour: 19, kcal: 700, protein: 45, fat: 25, carbs: 70 },
]

it('prompt texts are unchanged', async () => {
  const all = {
    labelOne: buildLabelPrompt([img]),
    labelTwo: buildLabelPrompt([img, img]),
    parse: buildParsePrompt('  2 Eier, 1 Scheibe Toast zum Frühstück ', 'de'),
    speech: buildSpeechPrompt({ format: 'wav', base64: 'UklGRg==' }, 'en'),
    suggest: buildSuggestPrompt(' About 40 g more protein ', { kcal: 912.6, protein: 59.5, fat: 30.4, carbs: 100.49 }, candidates),
    suggestAvoid: buildSuggestPrompt('A snack', { kcal: 250, protein: 10, fat: 5, carbs: 30 }, candidates, ['Skyr bowl', 'Oats']),
    plan: buildPlanPrompt('Plan the rest of the day', meals, candidates),
    planAvoid: buildPlanPrompt(' Plan the rest of the day ', meals, candidates, ['Old', 'Older']),
  }
  await expect(JSON.stringify(all, null, 2)).toMatchFileSnapshot('./__snapshots__/prompts.snapshot.json')
})
