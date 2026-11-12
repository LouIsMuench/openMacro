import { describe, expect, it } from 'vitest'
import { LABEL_SCHEMA, PARSE_SCHEMA, PING_SCHEMA, PLAN_SCHEMA, SUGGEST_SCHEMA } from './schemas'

/** Strict structured output: every object lists all properties as required and forbids extra ones. */
function objects(schema: unknown, out: Record<string, unknown>[] = []): Record<string, unknown>[] {
  if (!schema || typeof schema !== 'object') return out
  const s = schema as Record<string, unknown>
  if (s.properties) out.push(s)
  for (const v of Object.values(s)) if (v && typeof v === 'object') objects(v, out)
  return out
}

describe('AI schemas', () => {
  it.each([
    ['ping', PING_SCHEMA],
    ['parse', PARSE_SCHEMA],
    ['label', LABEL_SCHEMA],
    ['suggest', SUGGEST_SCHEMA],
    ['plan', PLAN_SCHEMA],
  ])('%s: every object is strict', (_, schema) => {
    const all = objects(schema)
    expect(all.length).toBeGreaterThan(0)
    for (const o of all) {
      expect(o.additionalProperties).toBe(false)
      expect([...(o.required as string[])].sort()).toEqual(Object.keys(o.properties as object).sort())
    }
  })
})
