import type { AiAudio, AiImage, AiRequest } from './provider'
import type { Candidate } from './candidates'
import type { PlanSlot } from './dayPlan'
import { LABEL_SCHEMA, PARSE_SCHEMA, PLAN_SCHEMA, SUGGEST_SCHEMA } from './schemas'

/**
 * Instructions for the AI requests: fixed English text, deterministic (same input → same text). The model only
 * reads and structures; every number shown in the app is computed in src/lib/.
 */

const LABEL_SYSTEM = [
  'You read nutrition labels from photos for a nutrition tracking app.',
  'Read the nutrition table per 100 g, or per 100 ml if the table only gives values per 100 ml (then set basis to "per100ml").',
  'Do not guess. Any value you cannot read clearly is null. Never compute a value that is not printed, except converting units (mg to g).',
  'List the names of fields that were hard to read in "uncertain" (use the JSON field names).',
  'Give name and brand only if they are printed on one of the photos; otherwise null.',
  'servingSize is the serving or portion printed on the label (amount and g or ml), otherwise null.',
  'Answer only with JSON that matches the schema.',
].join('\n')

/** F2: one or two photos (nutrition table first, optional front with the name). */
export function buildLabelPrompt(images: AiImage[]): AiRequest {
  return {
    system: LABEL_SYSTEM,
    text:
      images.length > 1
        ? 'Photo 1 shows the nutrition table, photo 2 the front of the pack. Read the label.'
        : 'The photo shows the nutrition table. Read the label.',
    images,
    schema: LABEL_SCHEMA,
    schemaName: 'nutrition_label',
  }
}

const PARSE_SYSTEM = [
  'You split a short description of a meal into single foods for a nutrition tracking app.',
  'For each food give the name as written, the quantity and the unit (g, ml, piece, slice, cup, tbsp, tsp, serving).',
  'Do not invent amounts: quantity and unit are null when the text does not say them.',
  'If a name is vague (e.g. "bread"), give up to four more precise names in "alternatives"; otherwise an empty list.',
  'hourHint is the hour (0-23) only if the text names a time or a meal: breakfast 8, lunch 12, dinner 19; otherwise null.',
  'Write the names in the language of the text. Answer only with JSON that matches the schema.',
].join(' ')

/** F1: only the typed or spoken text and the app language are sent; the catalog is matched on the device. */
export function buildParsePrompt(text: string, lang: string): AiRequest {
  return {
    system: PARSE_SYSTEM,
    text: `App language: ${lang}. Text: ${text.trim()}`,
    schema: PARSE_SCHEMA,
    schemaName: 'meal_description',
  }
}

const SPEECH_SYSTEM = [
  'You listen to a short spoken description of a meal and split it into single foods for a nutrition tracking app.',
  'For each food give the name as spoken, the quantity and the unit (g, ml, piece, slice, cup, tbsp, tsp, serving).',
  'Do not invent amounts: quantity and unit are null when the recording does not say them.',
  'If a name is vague (e.g. "bread"), give up to four more precise names in "alternatives"; otherwise an empty list.',
  'hourHint is the hour (0-23) only if a time or a meal is named: breakfast 8, lunch 12, dinner 19; otherwise null.',
  'Use only what is said. If nothing about food can be heard, return an empty list of items.',
  'Write the names in the language spoken. Answer only with JSON that matches the schema.',
].join(' ')

/** F1 by voice: the recording and the app language; same answer schema as the text version. */
export function buildSpeechPrompt(audio: AiAudio, lang: string): AiRequest {
  return {
    system: SPEECH_SYSTEM,
    text: `App language: ${lang}. The recording is a spoken description of what was eaten.`,
    audio,
    schema: PARSE_SCHEMA,
    schemaName: 'meal_description',
  }
}

const NEW_FOODS_RULE = [
  'Prefer foods from the list of candidates (use their ids).',
  'You may add at most two foods per combination that are not in the list: set id to null, give a common name in the language of the question, and your estimate of kcal, protein, fat and carbs per 100 g.',
  'For a food from the list, name and estimate are null.',
].join(' ')

const SUGGEST_SYSTEM = [
  'You suggest what to eat for the rest of the day in a nutrition tracking app.',
  'Choose up to three combinations, each of 1 to 5 foods with grams.',
  NEW_FOODS_RULE,
  'They should fit the question and the remaining targets. Use realistic portions, close to the usual amount.',
  '"reason" is one neutral sentence without numbers and without judgement (no "should", "too much", "healthy").',
  'Write title and reason in the language of the question. Answer only with JSON that matches the schema.',
].join(' ')

/** F3: the question, the four remaining values of today and the candidate list — nothing about weight or history. */
export function buildSuggestPrompt(
  question: string,
  remaining: { kcal: number; protein: number; fat: number; carbs: number },
  candidates: Candidate[],
  avoid: string[] = [],
): AiRequest {
  const lines = [
    `Question: ${question.trim()}`,
    `Remaining today: ${Math.round(remaining.kcal)} kcal, protein ${Math.round(remaining.protein)} g, fat ${Math.round(remaining.fat)} g, carbs ${Math.round(remaining.carbs)} g.`,
    `Candidates (per 100 g; usual amount): ${JSON.stringify(candidates)}`,
  ]
  if (avoid.length) lines.push(`Do not suggest these again: ${avoid.join('; ')}`)
  return { system: SUGGEST_SYSTEM, text: lines.join(' | '), schema: SUGGEST_SCHEMA, schemaName: 'what_fits' }
}

const PLAN_SYSTEM = [
  'You plan the rest of the day in a nutrition tracking app: one combination of 1 to 5 foods with grams for each meal that is asked for.',
  'Each meal should come close to its kcal and macro targets; the meals together use up the remaining day.',
  NEW_FOODS_RULE,
  'Use realistic portions. Do not repeat the same main food in every meal.',
  '"slot" is the slot of the meal as given. "reason" is one neutral sentence without numbers and without judgement (no "should", "too much", "healthy").',
  'Write title and reason in the language of the question. Answer only with JSON that matches the schema.',
].join(' ')

/** F3 "Rest of the day": the meals still ahead with their targets (computed by the app) and the candidate list. */
export function buildPlanPrompt(question: string, meals: PlanSlot[], candidates: Candidate[], avoid: string[] = []): AiRequest {
  const slots = meals.map((m) => ({
    slot: m.slot,
    time: `${String(m.hour).padStart(2, '0')}:00`,
    kcal: m.kcal,
    protein: m.protein,
    fat: m.fat,
    carbs: m.carbs,
  }))
  const lines = [
    `Question: ${question.trim()}`,
    `Meals to plan: ${JSON.stringify(slots)}`,
    `Candidates (per 100 g; usual amount): ${JSON.stringify(candidates)}`,
  ]
  if (avoid.length) lines.push(`Do not suggest these again: ${avoid.join('; ')}`)
  return { system: PLAN_SYSTEM, text: lines.join(' | '), schema: PLAN_SCHEMA, schemaName: 'day_plan' }
}
