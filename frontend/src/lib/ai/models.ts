import { defaultAiModel } from './defaults'

/**
 * Several saved models and the assignment per feature. Pure: migration of the old single `model`, reading the
 * `GET {baseUrl}/models` answer (OpenRouter-compatible), capability check, choice of the model per feature.
 */
export type AiFeature = 'label' | 'describe' | 'speech' | 'suggest'
export const AI_FEATURES: readonly AiFeature[] = ['label', 'describe', 'speech', 'suggest']
export type AiInput = 'image' | 'audio'

/** One saved model. `input` = what the provider reported at the time of saving (absent = unknown). */
export interface AiModelEntry {
  id: string
  modelId: string
  name: string
  input?: AiInput[]
}

export interface AiModelSettings {
  baseUrl?: string
  /** Legacy single model (before several models); migrated by `migrateAiModels`. */
  model?: string
  models?: AiModelEntry[]
  assign?: Partial<Record<AiFeature, string>>
}

/** A model from the provider's list. `image` / `audio` are undefined when the provider does not say. */
export interface ListedModel {
  modelId: string
  name: string
  image?: boolean
  audio?: boolean
}

/** What a feature needs the model to read; none for plain text. */
const requiredInput = (f: AiFeature): AiInput | null => (f === 'label' ? 'image' : f === 'speech' ? 'audio' : null)

/** Parses the `/models` answer. OpenRouter lists `architecture.input_modalities`; OpenAI and others only ids. */
export function parseModelsResponse(json: unknown): ListedModel[] {
  const data = (json as { data?: unknown } | null)?.data
  if (!Array.isArray(data)) return []
  const seen = new Set<string>()
  const out: ListedModel[] = []
  for (const raw of data) {
    if (!raw || typeof raw !== 'object') continue
    const m = raw as Record<string, unknown>
    const modelId = typeof m.id === 'string' ? m.id.trim() : ''
    if (!modelId || seen.has(modelId)) continue
    seen.add(modelId)
    const mods = (m.architecture as { input_modalities?: unknown } | undefined)?.input_modalities
    const known = Array.isArray(mods)
    out.push({
      modelId,
      name: typeof m.name === 'string' && m.name.trim() ? m.name.trim() : modelId,
      ...(known ? { image: mods.includes('image'), audio: mods.includes('audio') } : {}),
    })
  }
  return out.sort((a, b) => a.name.localeCompare(b.name))
}

/** Search over name and id (all words must appear) plus the optional capability filters. */
export function filterModels(list: readonly ListedModel[], query: string, need: { image?: boolean; audio?: boolean } = {}): ListedModel[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  return list.filter((m) => {
    if (need.image && !m.image) return false
    if (need.audio && !m.audio) return false
    const hay = `${m.name} ${m.modelId}`.toLowerCase()
    return words.every((w) => hay.includes(w))
  })
}

export const inputOf = (m: Pick<ListedModel, 'image' | 'audio'>): AiInput[] | undefined =>
  m.image === undefined && m.audio === undefined ? undefined : [...(m.image ? (['image'] as const) : []), ...(m.audio ? (['audio'] as const) : [])]

/** Features a new model is assigned to by itself: "Speech" only when the model reports audio input (else the browser/Android recognition keeps working). */
export const autoAssignFeatures = (input?: AiInput[]): AiFeature[] => AI_FEATURES.filter((f) => f !== 'speech' || !!input?.includes('audio'))

/**
 * Old settings (one `model`) → one entry assigned to every feature except "Speech" (before, speech used the
 * recognition of the device). Without a model nothing is created (the provider default applies). Settings that
 * already have `models` are returned unchanged. The entry's id is fixed (`LEGACY_MODEL_ID`), so the settings page
 * renders the same id it later writes (new entries get random ids, so it never clashes).
 */
export const LEGACY_MODEL_ID = 'm1'
export function migrateAiModels<T extends AiModelSettings>(ai: T): T {
  if (ai.models) return ai
  const { model, ...rest } = ai
  const modelId = model?.trim()
  if (!modelId) return { ...rest, models: [] } as unknown as T
  const id = LEGACY_MODEL_ID
  const assign = Object.fromEntries(autoAssignFeatures().map((f) => [f, id])) as Partial<Record<AiFeature, string>>
  return { ...rest, models: [{ id, modelId, name: modelId }], assign } as unknown as T
}

/** The saved entry assigned to a feature, or undefined. */
export function entryForFeature(ai: AiModelSettings | undefined, feature: AiFeature): AiModelEntry | undefined {
  if (!ai) return undefined
  const m = migrateAiModels(ai)
  const id = m.assign?.[feature]
  return id ? m.models?.find((e) => e.id === id) : undefined
}

/** The model ID to send for a feature: the assigned one, else the provider default ('' = none). */
export function modelForFeature(ai: AiModelSettings | undefined, feature: AiFeature): string {
  return entryForFeature(ai, feature)?.modelId.trim() || defaultAiModel(ai?.baseUrl)
}

/** The capability a feature misses according to what the provider reported; null when fine or unknown. */
export function missingInput(ai: AiModelSettings | undefined, feature: AiFeature): AiInput | null {
  const need = requiredInput(feature)
  const entry = entryForFeature(ai, feature)
  if (!need || !entry?.input) return null
  return entry.input.includes(need) ? null : need
}

/** Removes a model and every assignment to it. */
export function removeModel<T extends AiModelSettings>(ai: T, id: string): T {
  const m = migrateAiModels(ai)
  const assign = Object.fromEntries(Object.entries(m.assign ?? {}).filter(([, v]) => v !== id)) as AiModelSettings['assign']
  return { ...m, models: (m.models ?? []).filter((e) => e.id !== id), assign }
}
