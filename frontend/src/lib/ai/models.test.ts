import { describe, expect, it } from 'vitest'
import { AI_PROVIDERS, DEFAULT_AI_MODEL } from './defaults'
import {
  type AiModelSettings,
  autoAssignFeatures,
  entryForFeature,
  filterModels,
  LEGACY_MODEL_ID,
  migrateAiModels,
  missingInput,
  modelForFeature,
  parseModelsResponse,
  removeModel,
} from './models'

const listed = parseModelsResponse({
  data: [
    { id: 'b/vision', name: 'B Vision', architecture: { input_modalities: ['text', 'image'] } },
    { id: 'a/voice', name: 'A Voice', architecture: { input_modalities: ['text', 'audio'] } },
    { id: 'c/plain', architecture: { input_modalities: ['text'] } },
    { id: 'b/vision' },
    { name: 'no id' },
  ],
})

describe('parseModelsResponse', () => {
  it('reads names and capabilities, drops duplicates and rows without id, sorts by name', () => {
    expect(listed.map((m) => m.modelId)).toEqual(['a/voice', 'b/vision', 'c/plain'])
    expect(listed[0]).toMatchObject({ image: false, audio: true })
    expect(listed[2].name).toBe('c/plain')
  })
  it('leaves capabilities unknown when the provider lists only ids; garbage gives an empty list', () => {
    const [m] = parseModelsResponse({ data: [{ id: 'gpt-x' }] })
    expect(m.image).toBeUndefined()
    expect(parseModelsResponse(null)).toEqual([])
    expect(parseModelsResponse({ data: 'x' })).toEqual([])
  })
})

describe('filterModels', () => {
  it('searches name and id, all words, with capability filters', () => {
    expect(filterModels(listed, 'vision b').map((m) => m.modelId)).toEqual(['b/vision'])
    expect(filterModels(listed, '', { audio: true }).map((m) => m.modelId)).toEqual(['a/voice'])
    expect(filterModels(listed, '', { image: true, audio: true })).toEqual([])
    expect(filterModels(listed, '')).toHaveLength(3)
  })
})

describe('migration and choice per feature', () => {
  it('turns the old model into one entry assigned to every feature but Speech (that stays with the device)', () => {
    const m = migrateAiModels({ baseUrl: 'x', model: ' foo/bar ' })
    expect(m).toEqual({
      baseUrl: 'x',
      models: [{ id: LEGACY_MODEL_ID, modelId: 'foo/bar', name: 'foo/bar' }],
      assign: { label: LEGACY_MODEL_ID, describe: LEGACY_MODEL_ID, suggest: LEGACY_MODEL_ID },
    })
    expect(migrateAiModels(m)).toBe(m)
  })
  it('a new model takes Speech only when it reports audio input', () => {
    expect(autoAssignFeatures()).toEqual(['label', 'describe', 'suggest'])
    expect(autoAssignFeatures(['image'])).toEqual(['label', 'describe', 'suggest'])
    expect(autoAssignFeatures(['audio'])).toEqual(['label', 'describe', 'speech', 'suggest'])
  })
  it('without an old model nothing is created and the provider default applies', () => {
    expect(migrateAiModels({})).toEqual({ models: [] })
    expect(modelForFeature(undefined, 'label')).toBe(DEFAULT_AI_MODEL)
    expect(modelForFeature({ baseUrl: AI_PROVIDERS.openai }, 'label')).toBe('')
  })
  it('chooses the assigned model per feature, also from unmigrated settings', () => {
    const ai = {
      models: [
        { id: 'a', modelId: 'x/a', name: 'A' },
        { id: 'b', modelId: 'x/b', name: 'B' },
      ],
      assign: { label: 'a', speech: 'b' },
    }
    expect(modelForFeature(ai, 'label')).toBe('x/a')
    expect(modelForFeature(ai, 'speech')).toBe('x/b')
    expect(modelForFeature(ai, 'describe')).toBe(DEFAULT_AI_MODEL)
    expect(modelForFeature({ model: 'old/one' }, 'suggest')).toBe('old/one')
  })
  it('migrates the same way on every call: rename, remove and assign by the rendered id reach the stored entry', () => {
    const legacy: AiModelSettings = { model: 'old/one' }
    const rendered = migrateAiModels(legacy).models![0]
    // Each change starts from the migration of the stored (still legacy) settings, as the settings page does
    const written = migrateAiModels(legacy)
    expect(written).toEqual(migrateAiModels(legacy))
    const renamed = written.models!.map((x) => (x.id === rendered.id ? { ...x, name: 'Old' } : x))
    expect(renamed[0].name).toBe('Old')
    const assigned = { ...written, assign: { ...written.assign, speech: rendered.id } }
    expect(entryForFeature(assigned, 'speech')?.modelId).toBe('old/one')
    expect(removeModel(legacy, rendered.id).models).toEqual([])
    expect(entryForFeature(removeModel(legacy, rendered.id), 'label')).toBeUndefined()
  })
  it('removing a model clears its assignments', () => {
    const ai = { models: [{ id: 'a', modelId: 'x/a', name: 'A' }], assign: { label: 'a', describe: 'a' } }
    const r = removeModel(ai, 'a')
    expect(r.models).toEqual([])
    expect(entryForFeature(r, 'label')).toBeUndefined()
  })
})

describe('missingInput', () => {
  const ai = {
    models: [
      { id: 'a', modelId: 'x/a', name: 'A', input: ['image' as const] },
      { id: 'u', modelId: 'x/u', name: 'U' },
    ],
    assign: { label: 'a', speech: 'a', describe: 'a', suggest: 'u' },
  }
  it('warns only when the provider reported the capability as missing', () => {
    expect(missingInput(ai, 'speech')).toBe('audio')
    expect(missingInput(ai, 'label')).toBeNull()
    expect(missingInput(ai, 'describe')).toBeNull()
    expect(missingInput({ ...ai, assign: { speech: 'u' } }, 'speech')).toBeNull() // unknown = no warning
  })
})
