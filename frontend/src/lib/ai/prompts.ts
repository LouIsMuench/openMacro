import type { Candidate } from './candidates'
import type { PlanSlot } from './dayPlan'
import type { AiAudio, AiImage, AiRequest } from './provider'
import type { Rest } from './quick'
import { LABEL_SCHEMA, PARSE_SCHEMA, PARSE_UNITS, PLAN_SCHEMA, SUGGEST_SCHEMA } from './schemas'
import { MAX_ALTERNATIVES, MAX_NEW_PER_SUGGESTION, MAX_PARTS, MAX_SUGGESTIONS } from './validate'

/**
 * Instructions for the AI requests: fixed English text, deterministic (same input → same text). The model only
 * reads and structures; every number shown in the app is computed in src/lib/. Limits and units come from
 * validate.ts and schemas.ts, so the text asks for what the validation keeps.
 */

const word = (n: number) => ['zero', 'one', 'two', 'three', 'four', 'five'][n]
const JSON_ONLY = 'Answer only with JSON that matches the schema.'

const LABEL_SYSTEM = [
  'You read nutrition labels from photos for a nutrition tracking app.',
  'Read the nutrition table per 100 g, or per 100 ml if the table only gives values per 100 ml (then set basis to "per100ml").',
  'Do not guess. Any value you cannot read clearly is null. Never compute a value that is not printed, except converting units (mg to g).',
  'List the names of fields that were hard to read in "uncertain" (use the JSON field names).',
  'Give name and brand only if they are printed on one of the photos; otherwise null.',
  'servingSize is the serving or portion printed on the label (amount and g or ml), otherwise null.',
  JSON_ONLY,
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

/** F1 by text and by voice: the same rules, worded for the text or the recording. */
const describeSystem = (v: { intro: string; nameAs: string; source: string; hourIf: string; extra: string[]; language: string }) =>
  [
    v.intro,
    `For each food give the name as ${v.nameAs}, the quantity and the unit (${PARSE_UNITS.join(', ')}).`,
    `Do not invent amounts: quantity and unit are null when ${v.source} does not say them.`,
    `If a name is vague (e.g. "bread"), give up to ${word(MAX_ALTERNATIVES)} more precise names in "alternatives"; otherwise an empty list.`,
    `hourHint is the hour (0-23) only if ${v.hourIf}: breakfast 8, lunch 12, dinner 19; otherwise null.`,
    ...v.extra,
    `Write the names in ${v.language}. ${JSON_ONLY}`,
  ].join(' ')

const PARSE_SYSTEM = describeSystem({
  intro: 'You split a short description of a meal into single foods for a nutrition tracking app.',
  nameAs: 'written',
  source: 'the text',
  hourIf: 'the text names a time or a meal',
  extra: [],
  language: 'the language of the text',
})

/** F1: only the typed or spoken text and the app language are sent; the catalog is matched on the device. */
export function buildParsePrompt(text: string, lang: string): AiRequest {
  return {
    system: PARSE_SYSTEM,
    text: `App language: ${lang}. Text: ${text.trim()}`,
    schema: PARSE_SCHEMA,
    schemaName: 'meal_description',
  }
}

const SPEECH_SYSTEM = describeSystem({
  intro: 'You listen to a short spoken description of a meal and split it into single foods for a nutrition tracking app.',
  nameAs: 'spoken',
  source: 'the recording',
  hourIf: 'a time or a meal is named',
  extra: ['Use only what is said. If nothing about food can be heard, return an empty list of items.'],
  language: 'the language spoken',
})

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
  `You may add at most ${word(MAX_NEW_PER_SUGGESTION)} foods per combination that are not in the list: set id to null, give a common name in the language of the question, and your estimate of kcal, protein, fat and carbs per 100 g.`,
  'For a food from the list, name and estimate are null.',
].join(' ')
const REASON_RULE = '"reason" is one neutral sentence without numbers and without judgement (no "should", "too much", "healthy").'
const TITLE_REASON_LANGUAGE = `Write title and reason in the language of the question. ${JSON_ONLY}`

const SUGGEST_SYSTEM = [
  'You suggest what to eat for the rest of the day in a nutrition tracking app.',
  `Choose up to ${word(MAX_SUGGESTIONS)} combinations, each of 1 to ${MAX_PARTS} foods with grams.`,
  NEW_FOODS_RULE,
  'They should fit the question and the remaining targets. Use realistic portions, close to the usual amount.',
  REASON_RULE,
  TITLE_REASON_LANGUAGE,
].join(' ')

/** Text of a "What fits?" request: the question, what is asked for, the candidates, what not to suggest again. */
function fitsText(question: string, asked: string, candidates: Candidate[], avoid: string[]): string {
  const lines = [`Question: ${question.trim()}`, asked, `Candidates (per 100 g; usual amount): ${JSON.stringify(candidates)}`]
  if (avoid.length) lines.push(`Do not suggest these again: ${avoid.join('; ')}`)
  return lines.join(' | ')
}

/** F3: the question, the four remaining values of today and the candidate list — nothing about weight or history. */
export function buildSuggestPrompt(question: string, remaining: Rest, candidates: Candidate[], avoid: string[] = []): AiRequest {
  const left = `Remaining today: ${Math.round(remaining.kcal)} kcal, protein ${Math.round(remaining.protein)} g, fat ${Math.round(remaining.fat)} g, carbs ${Math.round(remaining.carbs)} g.`
  return { system: SUGGEST_SYSTEM, text: fitsText(question, left, candidates, avoid), schema: SUGGEST_SCHEMA, schemaName: 'what_fits' }
}

const PLAN_SYSTEM = [
  `You plan the rest of the day in a nutrition tracking app: one combination of 1 to ${MAX_PARTS} foods with grams for each meal that is asked for.`,
  'Each meal should come close to its kcal and macro targets; the meals together use up the remaining day.',
  NEW_FOODS_RULE,
  'Use realistic portions. Do not repeat the same main food in every meal.',
  `"slot" is the slot of the meal as given. ${REASON_RULE}`,
  TITLE_REASON_LANGUAGE,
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
  return {
    system: PLAN_SYSTEM,
    text: fitsText(question, `Meals to plan: ${JSON.stringify(slots)}`, candidates, avoid),
    schema: PLAN_SCHEMA,
    schemaName: 'day_plan',
  }
}
