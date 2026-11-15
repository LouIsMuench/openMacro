import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import * as XLSX from 'xlsx'
import { buildDataset, importExportFiles, parseExportCsv, parseExportWorkbook, readExportWorkbook, to24h, toISODate } from './importer'
import { hasSeed, loadSeed } from './testing/seed'

describe('importer helpers', () => {
  it('parses the export date and time formats', () => {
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
      // Export semantics: Serving Qty × Serving Weight (g) = logged grams (here 50 × 1 g).
      '"2024-05-01","08:00 AM","Oats","g","50","1","190","3.5","30","6.5","2"',
      '"2024-05-02","08:00 AM","Oats","serving","2","40","304","5.6","48","10.4",',
    ].join('\n')
    const ds = buildDataset({ foodLogCsv: parseExportCsv(csv) })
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

/** A workbook file as the export writes it (sheet name → rows). */
function workbookFile(name: string, sheets: Record<string, unknown[][]>): File {
  const wb = XLSX.utils.book_new()
  for (const [sheet, rows] of Object.entries(sheets)) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), sheet)
  return new File([XLSX.write(wb, { type: 'array', bookType: 'xlsx' })], name)
}
const FOOD_HEAD = ['Date', 'Time', 'Food Name', 'Serving Size', 'Serving Qty', 'Serving Weight (g)', 'Calories (kcal)', 'Fat (g)', 'Carbs (g)', 'Protein (g)']
const QUICK_HEAD = ['Date', 'Expenditure', 'Trend Weight (kg)', 'Weight (kg)', 'Calories (kcal)', 'Protein (g)', 'Fat (g)', 'Carbs (g)', 'Steps']

describe('newer spreadsheet exports (Quick Export + Food Log sheets)', () => {
  it('reads daily values and the food log from one workbook, also when it is named .csv', async () => {
    const quick = workbookFile('export-20261106184446.csv', {
      'Quick Export': [QUICK_HEAD, ['2026-11-02', 2500, 85.2, 85.4, 1800, 180, 60, 140, 9000], ['2026-11-03', 2490, 85.1, null, 1500, 150, 50, 120, 400]],
      'Food Log': [FOOD_HEAD, ['2026-11-02', '08:12', 'Eier', 'g', '200', '1', '274', '19', '3', '24']],
    })
    const ds = await importExportFiles([quick])
    expect(ds.days.map((d) => d.date)).toEqual(['2026-11-02', '2026-11-03'])
    expect(ds.days[0]).toMatchObject({ scaleWeight: 85.4, calories: 1800, protein: 180, steps: 9000, mfTrendWeight: 85.2, mfExpenditure: 2500 })
    expect(ds.days[1]).toMatchObject({ scaleWeight: null, calories: 1500, steps: null }) // 400 steps = sensor dropout
    expect(ds.foodLogs).toEqual([expect.objectContaining({ date: '2026-11-02', time: '08:12', foodName: 'Eier', calories: 274 })])
  })

  it('combines several exports; the newer one wins per day and food days are never doubled', async () => {
    const older = workbookFile('export-20261020.xlsx', {
      'Scale Weight': [
        ['Date', 'Weight (kg)', 'Fat Percent'],
        ['2026-10-01', 86, null],
        ['2026-11-02', 99, null],
      ],
      'Calories & Macros': [
        ['Date', 'Calories (kcal)', 'Fat (g)', 'Carbs (g)', 'Protein (g)'],
        ['2026-10-01', 2000, 70, 200, 150],
      ],
    })
    const csv = new File(
      [
        [
          FOOD_HEAD.map((h) => `"${h}"`).join(','),
          '"2026-10-01","07:00","Oats","g","100","1","372","7","59","13"',
          '"2026-11-02","07:00","Old","g","1","1","1","0","0","0"',
        ].join('\n'),
      ],
      'export-20261020.csv',
    )
    const newer = workbookFile('export-20261106.xlsx', {
      'Quick Export': [QUICK_HEAD, ['2026-11-02', 2500, 85.2, 85.4, 1800, 180, 60, 140, 9000]],
      'Food Log': [FOOD_HEAD, ['2026-11-02', '08:12', 'Eier', 'g', '200', '1', '274', '19', '3', '24']],
    })
    const ds = await importExportFiles([newer, csv, older]) // order of selection does not matter
    const day = (d: string) => ds.days.find((x) => x.date === d)
    expect(day('2026-10-01')).toMatchObject({ scaleWeight: 86, calories: 2000 })
    expect(day('2026-11-02')).toMatchObject({ scaleWeight: 85.4, calories: 1800 })
    expect(ds.foodLogs.map((l) => `${l.date} ${l.foodName}`)).toEqual(['2026-10-01 Oats', '2026-11-02 Eier'])
  })
})

describe('import limits', () => {
  it('skips impossible and far-off dates instead of building a huge grid', async () => {
    expect(toISODate('2024-13-45')).toBeNull()
    expect(toISODate('9999-12-31')).toBeNull()
    expect(toISODate('0100-01-01')).toBeNull()
    expect(toISODate('31.12.9999')).toBeNull()
    expect(toISODate(2958465)).toBeNull() // Excel serial of 9999-12-31
    expect(toISODate(1e20)).toBeNull() // no RangeError
    const file = workbookFile('export-20261106.xlsx', {
      'Quick Export': [QUICK_HEAD, ['2026-11-02', 2500, 85.2, 85.4, 1800, 180, 60, 140, 9000], ['2024-13-45', 2500, 85, 85, 1800, 180, 60, 140, 9000]],
      'Weight Trend': [
        ['Date', 'Trend Weight (kg)'],
        ['9999-12-31', 80],
      ],
      Expenditure: [
        ['Date', 'Expenditure'],
        [2958465, 2400],
      ],
      'Food Log': [FOOD_HEAD, ['0100-01-01', '08:12', 'Eier', 'g', '200', '1', '274', '19', '3', '24']],
    })
    const ds = await importExportFiles([file])
    expect(ds.days.map((d) => d.date)).toEqual(['2026-11-02'])
    expect(ds.meta).toMatchObject({ startDate: '2026-11-02', endDate: '2026-11-02' })
    expect(ds.foodLogs).toEqual([])
  })

  it('ends the grid today; a food row dated tomorrow is dropped together with its day', () => {
    const today = '2026-11-10'
    const ds = buildDataset({
      today,
      workbook: {
        weights: new Map([['2026-11-09', { scaleWeight: 80, fatPercent: null }]]),
        macros: new Map(),
        steps: new Map(),
        mfTrend: new Map([['2026-11-11', 80]]),
        mfExpenditure: new Map(),
      },
      foodLogCsv: [
        { Date: '2026-11-10', 'Food Name': 'Oats', 'Calories (kcal)': '190' },
        { Date: '2026-11-11', 'Food Name': 'Eggs', 'Calories (kcal)': '150' },
      ],
    })
    expect(ds.meta.endDate).toBe(today)
    expect(ds.days.map((d) => d.date)).toEqual(['2026-11-09', today])
    expect(ds.foodLogs.map((l) => `${l.date} ${l.foodName}`)).toEqual(['2026-11-10 Oats'])
    expect(ds.foods.map((f) => f.name)).toEqual(['Oats'])
  })

  it('reads only the sheets the importer uses', () => {
    const bytes = XLSX.write(
      (() => {
        const wb = XLSX.utils.book_new()
        XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Date', 'Steps']]), 'Steps')
        XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['huge']]), 'Other Sheet')
        return wb
      })(),
      { type: 'array', bookType: 'xlsx' },
    )
    const wb = readExportWorkbook(bytes)
    expect(wb.Sheets.Steps).toBeDefined()
    expect(wb.Sheets['Other Sheet']).toBeUndefined()
  })

  it('rejects a file over 50 MB before reading it', async () => {
    const big = new File(['x'], 'export-big.xlsx')
    Object.defineProperty(big, 'size', { value: 50 * 1024 * 1024 + 1 })
    const read = vi.spyOn(big, 'arrayBuffer')
    await expect(importExportFiles([big])).rejects.toThrow(/50 MB/)
    expect(read).not.toHaveBeenCalled()
  })
})

const RAW_DIR = fileURLToPath(new URL('../../../data_raw/', import.meta.url))
const raw = existsSync(RAW_DIR) ? readdirSync(RAW_DIR) : []
// The reference pair is the classic full export (separate sheets + a text CSV food log), not later quick exports.
const isClassicXlsx = (f: string) => XLSX.read(readFileSync(RAW_DIR + f)).SheetNames.includes('Scale Weight')
const isTextCsv = (f: string) =>
  readFileSync(RAW_DIR + f)
    .subarray(0, 2)
    .toString() !== 'PK'
const xlsxFile = raw
  .filter((f) => /\.xlsx$/.test(f) && isClassicXlsx(f))
  .sort()
  .at(-1)
const csvFile = raw
  .filter((f) => /\.csv$/.test(f) && isTextCsv(f))
  .sort()
  .at(-1)

describe.skipIf(!hasSeed || !xlsxFile || !csvFile)('browser importer ≡ prepare_seed.py on data_raw/', () => {
  it('reproduces local_seed.json', () => {
    const ds = buildDataset({
      workbook: parseExportWorkbook(readFileSync(RAW_DIR + xlsxFile)),
      foodLogCsv: parseExportCsv(readFileSync(RAW_DIR + csvFile!, 'utf8')),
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

describe.skipIf(raw.filter((f) => /\.(xlsx|csv)$/.test(f)).length < 2)('every export in data_raw/ together', () => {
  it('covers the newest export and keeps day totals for every food-log day', async () => {
    const files = raw.filter((f) => /\.(xlsx|csv)$/.test(f)).map((f) => new File([readFileSync(RAW_DIR + f)], f))
    const ds = await importExportFiles(files)
    const last = ds.foodLogs.reduce((a, l) => (l.date > a ? l.date : a), '')
    expect(ds.meta.endDate >= last).toBe(true)
    const days = new Map(ds.days.map((d) => [d.date, d]))
    const missing = [...new Set(ds.foodLogs.map((l) => l.date))].filter((d) => days.get(d)?.calories == null)
    expect(missing).toEqual([])
    expect(ds.meta.foodLogCount).toBeGreaterThan(4010) // the classic export plus the newer food logs
  })
})
