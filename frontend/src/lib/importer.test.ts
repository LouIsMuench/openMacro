import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { buildDataset, parseTrackerAppCsv, parseTrackerAppWorkbook, to24h, toISODate } from './importer'
import { hasSeed, loadSeed } from './testing/seed'

describe('importer helpers', () => {
  it('parses TrackerApp date and time formats', () => {
    expect(toISODate(45392)).toBe('2024-04-10') // Excel serial
    expect(toISODate('3/14/2023')).toBe('2023-03-14')
    expect(toISODate('2024-04-29')).toBe('2024-04-29')
    expect(to24h('04:00 PM')).toBe('16:00')
    expect(to24h('12:30 AM')).toBe('00:30')
    expect(to24h('12:05 PM')).toBe('12:05')
  })

  it('builds a dataset from a CSV food log alone', () => {
    const csv = [
      '"Date","Time","Food Name","Serving Size","Serving Qty","Serving Weight (g)","Calories (kcal)","Fat (g)","Carbs (g)","Protein (g)","Sodium (mg)"',
      // TrackerApp semantics: Serving Qty × Serving Weight (g) = logged grams (here 50 × 1 g).
      '"2024-05-01","08:00 AM","Oats","g","50","1","190","3.5","30","6.5","2"',
      '"2024-05-02","08:00 AM","Oats","serving","2","40","304","5.6","48","10.4",',
    ].join('\n')
    const ds = buildDataset({ foodLogCsv: parseTrackerAppCsv(csv) })
    expect(ds.days.map((d) => d.date)).toEqual(['2024-05-01', '2024-05-02'])
    expect(ds.foodLogs[0]).toMatchObject({ time: '08:00', calories: 190, micros: { 'Sodium (mg)': 2 } })
    expect(ds.foods).toEqual([
      expect.objectContaining({
        name: 'Oats',
        logCount: 2,
        per100g: expect.objectContaining({ calories: 380, protein: 13 }),
        defaultServing: { label: 'serving', qty: 2, grams: 80 },
      }),
    ])
  })
})

const RAW_DIR = fileURLToPath(new URL('../../../data_raw/', import.meta.url))
const raw = existsSync(RAW_DIR) ? readdirSync(RAW_DIR) : []
const xlsxFile = raw
  .filter((f) => /^TrackerApp-.*\.xlsx$/.test(f))
  .sort()
  .at(-1)
const csvFile = raw
  .filter((f) => /^TrackerApp-.*\.csv$/.test(f))
  .sort()
  .at(-1)

describe.skipIf(!hasSeed || !xlsxFile || !csvFile)('browser importer ≡ prepare_seed.py on data_raw/', () => {
  it('reproduces local_seed.json', () => {
    const ds = buildDataset({
      workbook: parseTrackerAppWorkbook(readFileSync(RAW_DIR + xlsxFile)),
      foodLogCsv: parseTrackerAppCsv(readFileSync(RAW_DIR + csvFile!, 'utf8')),
    })
    const seed = loadSeed()
    const { generatedAt: _a, sources: _b, ...meta } = ds.meta
    const { generatedAt: _c, sources: _d, ...seedMeta } = seed.meta
    expect(meta).toEqual(seedMeta)
    expect(meta).toMatchObject({ cutoffDate: '2024-04-10', dayCount: 924, foodLogCount: 4010, foodCount: 258 })
    expect(ds.days).toEqual(seed.days)
    expect(ds.foodLogs).toEqual(seed.foodLogs)
    expect(ds.foods).toEqual(seed.foods)
  })

  it('gram/ml-based catalog items have plausible energy density (≤ 900 kcal/100 g, pure fat)', () => {
    // Guards the qty × unit-weight semantics. Custom "serving" units may carry user-entered dummy weights
    // in the export (e.g. 666 kcal per "20 g serving") and are deliberately kept as exported.
    const { foods } = loadSeed()
    const implausible = foods.filter((f) => ['g', 'ml'].includes(f.defaultServing?.label ?? '') && (f.per100g?.calories ?? 0) > 905)
    expect(implausible.map((f) => `${f.name}: ${f.per100g?.calories}`)).toEqual([])
  })
})
