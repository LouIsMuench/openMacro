import type { AiImage, AiRequest } from './provider'
import { LABEL_SCHEMA } from './schemas'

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
