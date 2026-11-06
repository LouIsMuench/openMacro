import { describe, expect, it } from 'vitest'
import { createEmptyData, SCHEMA_VERSION } from './appState'
import { MIGRATIONS, migrateAppData, SchemaError } from './migrations'

const current = () => ({ ...createEmptyData(), updatedAt: 5 })

describe('schema migrations', () => {
  it('passes current data through unchanged', () => {
    const d = current()
    expect(migrateAppData(JSON.parse(JSON.stringify(d)))).toEqual(d)
  })

  it('has a step for every older version up to the current one', () => {
    for (let v = 1; v < SCHEMA_VERSION; v++) expect(MIGRATIONS[v], `missing MIGRATIONS[${v}]`).toBeTypeOf('function')
  })

  it('applies steps in order and stamps the new version (example v1 → v3)', () => {
    const v1 = { ...current(), schemaVersion: 1, foods: [{ id: 'a', name: 'A', logCount: 0, lastLogged: '2026-11-01' }] }
    const migrations = {
      1: (o: Record<string, unknown>) => ({ ...o, meals: [] }),
      2: (o: Record<string, unknown>) => ({ ...o, foods: (o.foods as { name: string }[]).map((f) => ({ ...f, name: f.name.toLowerCase() })) }),
    }
    const out = migrateAppData(v1, { migrations, target: 3 }) as unknown as Record<string, unknown>
    expect(out.schemaVersion).toBe(3)
    expect(out.meals).toEqual([])
    expect((out.foods as { name: string }[])[0].name).toBe('a')
  })

  it('rejects data from a newer app version instead of downgrading it', () => {
    const e = (() => {
      try {
        migrateAppData({ ...current(), schemaVersion: SCHEMA_VERSION + 1 })
      } catch (err) {
        return err
      }
    })()
    expect(e).toBeInstanceOf(SchemaError)
    expect((e as SchemaError).kind).toBe('too-new')
    expect((e as SchemaError).message).toMatch(/newer version of openMacro/)
  })

  it('rejects foreign or broken payloads and missing steps', () => {
    for (const bad of [null, 'x', [], { foo: 1 }, { schemaVersion: 0 }, { schemaVersion: 1.5 }, { schemaVersion: SCHEMA_VERSION }]) {
      expect(() => migrateAppData(bad)).toThrow(SchemaError)
    }
    expect(() => migrateAppData({ ...current(), schemaVersion: 1 }, { migrations: {}, target: 2 })).toThrow(/No migration from data version 1 to 2/)
  })
})
