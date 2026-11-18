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

  it('rejects malformed data as invalid (also after migrating an older version)', () => {
    const patches = [{ foodLogs: {} }, { foods: null }, { settings: 'x' }, { updatedAt: Number.NaN }, { updatedAt: Number.POSITIVE_INFINITY }]
    for (const schemaVersion of [1, SCHEMA_VERSION]) {
      for (const patch of patches) {
        const e = (() => {
          try {
            migrateAppData({ ...current(), schemaVersion, ...patch })
          } catch (err) {
            return err
          }
        })()
        expect(e, JSON.stringify({ schemaVersion, patch })).toBeInstanceOf(SchemaError)
        expect((e as SchemaError).kind).toBe('invalid')
      }
    }
  })

  it('still loads a v1 backup without meals or check-ins', () => {
    const { meals: _m, checkIns: _c, ...v1 } = { ...current(), schemaVersion: 1 }
    const out = migrateAppData(JSON.parse(JSON.stringify(v1)))
    expect(out.meals).toEqual([])
    expect(out.checkIns).toEqual([])
  })
})

describe('v3 → v4: neutral source names', () => {
  const v3 = (extra: Record<string, unknown>) => ({ ...current(), schemaVersion: 3, ...extra })

  it('turns an unknown data source into the generic file import', () => {
    expect(migrateAppData(v3({ source: 'some-old-import' })).source).toBe('file-import')
    expect(migrateAppData(v3({ source: 42 })).source).toBe('file-import')
  })

  it('turns unknown food sources into "imported"', () => {
    const foods = [
      { id: 'a', name: 'A', logCount: 0, lastLogged: '2026-11-01', source: 'some-old-app' },
      { id: 'b', name: 'B', logCount: 0, lastLogged: '2026-11-01' },
    ]
    const out = migrateAppData(v3({ foods }))
    expect(out.foods[0].source).toBe('imported')
    expect(out.foods[1].source).toBeUndefined()
  })

  it('keeps known values as they are', () => {
    const foods = (['custom', 'recipe', 'openfoodfacts', 'imported'] as const).map((source, i) => ({
      id: `f${i}`,
      name: 'F',
      logCount: 0,
      lastLogged: '2026-11-01',
      source,
    }))
    for (const source of ['onboarding', 'file-import', 'dev-seed', 'backup', 'server'] as const) {
      const out = migrateAppData(v3({ source, foods }))
      expect(out.source).toBe(source)
      expect(out.foods.map((f) => f.source)).toEqual(['custom', 'recipe', 'openfoodfacts', 'imported'])
    }
  })

  it('restores a schema-3 backup to the current version', () => {
    const backup = JSON.parse(JSON.stringify(v3({ source: 'backup' })))
    const out = migrateAppData(backup)
    expect(out.schemaVersion).toBe(SCHEMA_VERSION)
    expect(out.source).toBe('backup')
  })
})

describe('entry times', () => {
  it('a backup or sync payload with an empty or malformed time stores null (current and older versions)', () => {
    const foodLogs = [
      { id: 'a', date: '2026-11-01', time: '', foodName: 'A' },
      { id: 'b', date: '2026-11-01', time: '7:05', foodName: 'B' },
      { id: 'c', date: '2026-11-01', time: '25:00', foodName: 'C' },
      { id: 'd', date: '2026-11-01', time: '19:45', foodName: 'D' },
    ]
    for (const schemaVersion of [1, SCHEMA_VERSION]) {
      const out = migrateAppData(JSON.parse(JSON.stringify({ ...current(), schemaVersion, foodLogs })))
      expect(out.foodLogs.map((l) => l.time)).toEqual([null, '07:05', null, '19:45'])
    }
  })
})
