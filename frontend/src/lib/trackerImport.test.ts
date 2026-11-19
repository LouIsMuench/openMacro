import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { buildDataset, importExportFiles, parseExportCsv, type WorkbookData } from './importer'
import { detectFormat, mergeIntoWorkbook, parseTrackerRows } from './trackerImport'
import type { ImportedDataset } from './types'

const rows = (csv: string) => parseExportCsv(csv)
const emptyWb = (): WorkbookData => ({ weights: new Map(), macros: new Map(), steps: new Map(), mfTrend: new Map(), mfExpenditure: new Map() })

const CRONO_SERVINGS =
  'Day,Time,Group,Food Name,Amount,Energy (kcal),Protein (g),Carbs (g),Fat (g),Fiber (g)\n2026-10-01,,Breakfast,"Oats, rolled",80.00 g,300,10.6,54,5.3,8\n2026-10-01,,Dinner,Chicken Breast,150.00 g,248,46,0,5.4,0\n'
const CRONO_BIOMETRICS = 'Day,Group,Metric,Unit,Amount\n2026-10-01,Weight,Weight,lbs,180\n2026-10-02,Weight,Weight,kg,81.2\n'
const CRONO_DAILY = 'Date,Energy (kcal),Protein (g),Carbs (g),Fat (g)\n2026-10-03,2100,150,220,70\n'
const MFP_NUTRITION =
  'Date,Meal,Calories,Fat (g),Carbohydrates (g),Protein (g),Fiber,Note\n2026-10-01,Breakfast,450,12,60,25,6,\n2026-10-01,Lunch,700,25,80,40,8,\n'
const MFP_WEIGHT_LBS = 'Date,Weight\n2026-10-01,176.4\n2026-10-02,176.0\n'
const LOSEIT_LOG =
  'Date,Name,Type,Quantity,Units,Calories,Fat (g),Protein (g),Carbohydrates (g)\n10/01/2026,Banana,Snacks,120,Grams,107,0.4,1.3,27\n10/01/2026,Pasta,Dinner,1,Serving,400,2,14,80\n'

describe('import from other trackers', () => {
  it('Cronometer servings, daily summary and biometrics (lbs converted)', () => {
    const servings = rows(CRONO_SERVINGS)
    expect(detectFormat(Object.keys(servings[0]))).toBe('cronometer')
    const s = parseTrackerRows(servings)
    expect(s.foodRows).toHaveLength(2)
    expect(s.foodRows[0]).toMatchObject({
      Date: '2026-10-01',
      Time: '08:00',
      'Food Name': 'Oats, rolled',
      'Serving Qty': '80',
      'Serving Size': 'g',
      'Serving Weight (g)': '1',
      'Calories (kcal)': '300',
      'Fiber (g)': '8',
    })

    const bio = parseTrackerRows(rows(CRONO_BIOMETRICS))
    expect(bio.weights.get('2026-10-01')).toBe(81.65)
    expect(bio.weights.get('2026-10-02')).toBe(81.2)

    const daily = parseTrackerRows(rows(CRONO_DAILY))
    expect(daily.totals.get('2026-10-03')).toEqual({ calories: 2100, protein: 150, carbs: 220, fat: 70 })
  })

  it('MyFitnessPal nutrition summary (per meal) and measurements', () => {
    const n = rows(MFP_NUTRITION)
    expect(detectFormat(Object.keys(n[0]))).toBe('myfitnesspal')
    const d = parseTrackerRows(n)
    expect(d.foodRows.map((r) => [r['Food Name'], r.Time])).toEqual([
      ['Breakfast', '08:00'],
      ['Lunch', '12:00'],
    ])
    const w = parseTrackerRows(rows(MFP_WEIGHT_LBS))
    expect(w.weights.get('2026-10-01')).toBe(80.01) // no unit given, but values only make sense in pounds
    const kg = parseTrackerRows(rows('Date,Weight\n2026-10-01,80.1\n'))
    expect(kg.weights.get('2026-10-01')).toBe(80.1)
  })

  it('keeps weigh-ins from 20 to 400 kg including both bounds', () => {
    const w = parseTrackerRows(rows('Date,Weight (kg)\n2026-10-01,19.9\n2026-10-02,20\n2026-10-03,400\n2026-10-04,400.1\n'))
    expect([...w.weights]).toEqual([
      ['2026-10-02', 20],
      ['2026-10-03', 400],
    ])
  })

  it('Lose It food log with grams, then builds a dataset with day totals', () => {
    const l = rows(LOSEIT_LOG)
    expect(detectFormat(Object.keys(l[0]))).toBe('loseit')
    const data = parseTrackerRows(l)
    expect(data.foodRows[0]).toMatchObject({ Date: '2026-10-01', Time: '15:00', 'Serving Qty': '120', 'Serving Weight (g)': '1' })
    const wb = emptyWb()
    mergeIntoWorkbook(wb, data)
    expect(wb.macros.get('2026-10-01')).toEqual({ calories: 507, protein: 15.3, carbs: 107, fat: 2.4 })
    const ds = buildDataset({ workbook: wb, foodLogCsv: data.foodRows, keepEarlyData: true })
    expect(ds.days[0]).toMatchObject({ date: '2026-10-01', calories: 507 })
    expect(ds.foodLogs).toHaveLength(2)
    expect(ds.foods.find((f) => f.name === 'Banana')!.per100g!.calories).toBe(89.17)
  })
})

/** Drops the only non-deterministic field (generation time) before a snapshot. */
const stable = (ds: ImportedDataset) => {
  const { generatedAt: _g, ...meta } = ds.meta
  return { ...ds, meta }
}
const csvFile = (name: string, text: string) => new File([text], name)

describe('whole-dataset snapshots of tracker CSVs through the browser entry point', () => {
  // importExportFiles has no `today` parameter: fix the clock (Date only, midday UTC so the local day is the same everywhere).
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-11-16T12:00:00Z'))
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('Cronometer (servings, biometrics, daily summary)', async () => {
    const ds = await importExportFiles([
      csvFile('cronometer-servings.csv', CRONO_SERVINGS),
      csvFile('cronometer-biometrics.csv', CRONO_BIOMETRICS),
      csvFile('cronometer-daily.csv', CRONO_DAILY),
    ])
    expect(stable(ds)).toMatchSnapshot()
  })

  it('MyFitnessPal (nutrition summary, weight)', async () => {
    const ds = await importExportFiles([csvFile('mfp-nutrition.csv', MFP_NUTRITION), csvFile('mfp-weight.csv', MFP_WEIGHT_LBS)])
    expect(stable(ds)).toMatchSnapshot()
  })

  it('Lose It (food log)', async () => {
    expect(stable(await importExportFiles([csvFile('loseit.csv', LOSEIT_LOG)]))).toMatchSnapshot()
  })
})
