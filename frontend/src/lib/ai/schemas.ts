import type { JsonSchema } from './provider'

/**
 * JSON schemas of the three AI answers (strict structured output: every object lists all its properties as
 * required and allows nothing else; "may be missing" is `null`), plus the TypeScript types after validation.
 */

const nullable = (type: string) => ({ type: [type, 'null'] })

/** "Test" on the settings page: the smallest possible answer. */
export const PING_SCHEMA: JsonSchema = {
  type: 'object',
  properties: { ok: { type: 'boolean' } },
  required: ['ok'],
  additionalProperties: false,
}

// ---- F1: text → foods with amounts
export const PARSE_UNITS = ['g', 'ml', 'piece', 'slice', 'cup', 'tbsp', 'tsp', 'serving'] as const
export type ParseUnit = (typeof PARSE_UNITS)[number]

export interface ParseItem {
  name: string
  quantity: number | null
  unit: ParseUnit | null
  alternatives: string[]
}
export interface ParseResult {
  hourHint: number | null
  items: ParseItem[]
}

export const PARSE_SCHEMA: JsonSchema = {
  type: 'object',
  properties: {
    hourHint: nullable('integer'),
    items: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          quantity: nullable('number'),
          unit: { type: ['string', 'null'], enum: [...PARSE_UNITS, null] },
          alternatives: { type: 'array', items: { type: 'string' } },
        },
        required: ['name', 'quantity', 'unit', 'alternatives'],
        additionalProperties: false,
      },
    },
  },
  required: ['hourHint', 'items'],
  additionalProperties: false,
}

// ---- F2: label photo → nutrition per 100 g / 100 ml
export const LABEL_NUMBER_FIELDS = ['kcal', 'kj', 'protein', 'carbs', 'sugar', 'fat', 'saturatedFat', 'fiber', 'salt'] as const
export type LabelNumberField = (typeof LABEL_NUMBER_FIELDS)[number]
export type LabelField = LabelNumberField | 'name' | 'brand' | 'servingSize'

export interface LabelResult extends Record<LabelNumberField, number | null> {
  name: string | null
  brand: string | null
  basis: 'per100g' | 'per100ml'
  servingSize: { amount: number; unit: 'g' | 'ml' } | null
  uncertain: LabelField[]
}

export const LABEL_SCHEMA: JsonSchema = {
  type: 'object',
  properties: {
    name: nullable('string'),
    brand: nullable('string'),
    basis: { type: 'string', enum: ['per100g', 'per100ml'] },
    ...Object.fromEntries(LABEL_NUMBER_FIELDS.map((f) => [f, nullable('number')])),
    servingSize: {
      type: ['object', 'null'],
      properties: { amount: { type: 'number' }, unit: { type: 'string', enum: ['g', 'ml'] } },
      required: ['amount', 'unit'],
      additionalProperties: false,
    },
    uncertain: { type: 'array', items: { type: 'string' } },
  },
  required: ['name', 'brand', 'basis', ...LABEL_NUMBER_FIELDS, 'servingSize', 'uncertain'],
  additionalProperties: false,
}

// ---- F3: "What fits?" → up to three combinations of the sent candidates
export interface SuggestPart {
  id: string
  grams: number
}
export interface Suggestion {
  title: string
  reason: string
  parts: SuggestPart[]
}
export interface SuggestResult {
  suggestions: Suggestion[]
}

export const SUGGEST_SCHEMA: JsonSchema = {
  type: 'object',
  properties: {
    suggestions: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          reason: { type: 'string' },
          parts: {
            type: 'array',
            items: {
              type: 'object',
              properties: { id: { type: 'string' }, grams: { type: 'number' } },
              required: ['id', 'grams'],
              additionalProperties: false,
            },
          },
        },
        required: ['title', 'reason', 'parts'],
        additionalProperties: false,
      },
    },
  },
  required: ['suggestions'],
  additionalProperties: false,
}
