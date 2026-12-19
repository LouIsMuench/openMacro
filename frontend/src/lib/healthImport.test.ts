import { describe, expect, it } from 'vitest'
import { createEmptyData, initFromOnboarding, upsertDay } from './appState'
import { setDayTotals, setWeighIn } from './dataManager'
import { addLogs } from './foodLog'
import { assertImportSize, localDate, MAX_IMPORT_BYTES, mergeHealthData, parseHealthCsv } from './healthImport'

/** A fixed clock for mergeHealthData: its date check accepts days up to the day after this. */
const NOW = Date.parse('2026-11-15T12:00:00')

const base = () =>
  initFromOnboarding(
    createEmptyData(),
    {
      sex: 'male',
      ageYears: 30,
      heightCm: 180,
      weightKg: 80,
      activity: 'light',
      goalRatePctPerWeek: 0,
      date: '2026-11-01',
    },
    1,
  )

describe('health data import', () => {
  it('imports steps, first weigh-in per day and body fat with a weight', () => {
    const { data, changes } = mergeHealthData(
      base(),
      {
        steps: [
          { date: '2026-11-02', count: 8423.6 },
          { date: '2026-11-03', count: 640 },
        ],
        weights: [
          { time: '2026-11-02T18:00:00', kg: 80.4 },
          { time: '2026-11-02T06:30:00', kg: 79.81 }, // morning → wins
          { time: '2026-11-03T07:00:00', kg: 79.7 },
        ],
        bodyFat: [
          { time: '2026-11-02T06:30:00', percent: 18.25 },
          { time: '2026-11-04T07:00:00', percent: 18 },
        ],
      },
      NOW + 5,
    )
    expect(data.days['2026-11-02']).toMatchObject({
      steps: 8424,
      scaleWeight: 79.81,
      fatPercent: 18.3,
      sources: { steps: 'health', scaleWeight: 'health', fatPercent: 'health' },
    })
    expect(data.days['2026-11-03']).toMatchObject({ scaleWeight: 79.7, steps: null }) // < 1,000 steps = dropout
    expect(data.days['2026-11-04']).toBeUndefined() // body fat without a weigh-in is not imported
    expect(changes).toEqual({ weights: 2, steps: 1, bodyFat: 1, calories: 0, skippedManual: 0 })
    expect(data.updatedAt).toBe(NOW + 5)
  })

  it('never overwrites your own values, but refreshes imported ones', () => {
    const d = upsertDay(base(), '2026-11-02', { scaleWeight: 79.5 }, 2) // entered by hand
    const first = mergeHealthData(d, { weights: [{ time: '2026-11-02T07:00:00', kg: 79.9 }], steps: [{ date: '2026-11-02', count: 5000 }] }, NOW + 3)
    expect(first.data.days['2026-11-02'].scaleWeight).toBe(79.5)
    expect(first.changes).toMatchObject({ weights: 0, steps: 1, skippedManual: 1 })
    expect(first.data.days['2026-11-01'].scaleWeight).toBe(80) // onboarding weight is yours too

    const later = mergeHealthData(first.data, { steps: [{ date: '2026-11-02', count: 9000 }] }, NOW + 4)
    expect(later.data.days['2026-11-02'].steps).toBe(9000) // imported value refreshed
  })

  it('a manual edit makes an imported value yours', () => {
    const imported = mergeHealthData(base(), { weights: [{ time: '2026-11-02T07:00:00', kg: 79.9 }] }, NOW + 3).data
    const edited = setWeighIn(imported, '2026-11-02', 79.6, null, 4)
    expect(edited.days['2026-11-02'].sources).toBeUndefined()
    const again = mergeHealthData(edited, { weights: [{ time: '2026-11-02T07:00:00', kg: 79.9 }] }, NOW + 5)
    expect(again.data.days['2026-11-02'].scaleWeight).toBe(79.6)
  })

  it('is idempotent and leaves data untouched when nothing changes', () => {
    const input = { steps: [{ date: '2026-11-02', count: 7000 }], weights: [{ time: '2026-11-02T07:00:00', kg: 79.9 }] }
    const once = mergeHealthData(base(), input, NOW + 3).data
    const twice = mergeHealthData(once, input, NOW + 9)
    expect(twice.data).toBe(once)
    expect(twice.changes).toEqual({ weights: 0, steps: 0, bodyFat: 0, calories: 0, skippedManual: 0 })
  })

  it('keeps weigh-ins from 20 to 400 kg including both bounds', () => {
    const weights = [19.9, 20, 400, 400.1].map((kg, i) => ({ time: `2026-11-0${i + 2}T07:00:00`, kg }))
    const { data, changes } = mergeHealthData(base(), { weights }, NOW + 3)
    expect(changes.weights).toBe(2)
    expect(['2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05'].map((d) => data.days[d]?.scaleWeight ?? null)).toEqual([null, 20, 400, null])
  })

  it('extends the start date for older history', () => {
    const { data } = mergeHealthData(base(), { weights: [{ time: '2026-10-20T07:00:00', kg: 81 }] }, NOW + 3)
    expect(data.startDate).toBe('2026-10-20')
  })

  it('fills calories only on days without entries or own totals, and marks partial days', () => {
    let d = setDayTotals(base(), '2026-11-04', { calories: 2100, protein: 150, fat: 70, carbs: 200 }) // own total
    d = addLogs(d, [
      {
        id: 'l1',
        date: '2026-11-03',
        time: '12:00',
        foodName: 'Lunch',
        calories: 500,
        protein: 30,
        carbs: 50,
        fat: 15,
        servingSize: null,
        servingQty: null,
        servingWeightG: null,
        micros: {},
      },
    ])
    const calories = ['2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05'].map((date, i) => ({ date, kcal: [2345.4, 1800, 1900, 400][i] }))
    const { data, changes } = mergeHealthData(d, { calories }, NOW + 3)
    expect(changes.calories).toBe(2)
    expect(['2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05'].map((x) => data.days[x]?.calories ?? null)).toEqual([2345, 500, 2100, 400])
    expect(data.days['2026-11-02'].isPartial).toBe(false)
    expect(data.days['2026-11-05'].isPartial).toBe(true)
    expect(data.days['2026-11-02'].sources?.calories).toBe('health')

    // Importing again changes nothing; a value of yours on an imported day wins from then on.
    expect(mergeHealthData(data, { calories }, NOW + 4).changes.calories).toBe(0)
    const mine = upsertDay(data, '2026-11-02', { calories: 2500 })
    expect(mine.days['2026-11-02'].sources?.calories).toBeUndefined()
    expect(mergeHealthData(mine, { calories }, NOW + 5).data.days['2026-11-02'].calories).toBe(2500)
  })

  it('uses the local calendar day of a timestamp', () => {
    expect(localDate('2026-11-02T12:00:00')).toBe('2026-11-02')
  })
})

describe('health CSV import', () => {
  it('reads date + steps/weight/body fat with loose headers and separators', () => {
    const csv = ['Date;Steps;Weight (kg);Body fat (%)', '2026-11-02;8 000;79,8;18,2', '2026-11-03;6500;;', 'bad;1;2;3'].join('\n').replace('8 000', '8000')
    expect(parseHealthCsv(csv)).toEqual({
      steps: [
        { date: '2026-11-02', count: 8000 },
        { date: '2026-11-03', count: 6500 },
      ],
      weights: [{ time: '2026-11-02T12:00:00', kg: 79.8, untimed: true }],
      bodyFat: [{ time: '2026-11-02T12:00:00', percent: 18.2 }],
    })
    expect(() => parseHealthCsv('steps,weight\n1,2')).toThrow(/date column/)
  })

  it('skips impossible and far-off dates; a year-100 row does not move the start date', () => {
    const csv = ['date,steps,weight', '0100-01-01,9000,80', '9999-12-31,9000,80', '2024-13-45,9000,80', '2026-11-02,7000,79'].join('\n')
    const input = parseHealthCsv(csv)
    expect(input.steps).toEqual([{ date: '2026-11-02', count: 7000 }])
    expect(input.weights).toEqual([{ time: '2026-11-02T12:00:00', kg: 79, untimed: true }])
    const { data } = mergeHealthData(base(), input, NOW + 3)
    expect(data.startDate).toBe('2026-11-01')
  })

  it('merge guards dates from any source (Health Connect too)', () => {
    const { data, changes } = mergeHealthData(
      base(),
      {
        steps: [{ date: '0100-01-01', count: 9000 }],
        weights: [{ time: '0100-01-01T07:00:00', kg: 80 }],
      },
      NOW + 3,
    )
    expect(data.startDate).toBe('2026-11-01')
    expect(Object.keys(data.days)).toEqual(['2026-11-01'])
    expect(changes).toEqual({ weights: 0, steps: 0, bodyFat: 0, calories: 0, skippedManual: 0 })
  })

  it('body fat on a far-off day is skipped by the date check, even with a weight that day', () => {
    const d = base()
    const far = { ...d, days: { ...d.days, '9999-12-31': { ...d.days['2026-11-01'], date: '9999-12-31', scaleWeight: 80 } } }
    const { data, changes } = mergeHealthData(far, { bodyFat: [{ time: '9999-12-31T07:00:00', percent: 18 }] }, NOW + 3)
    expect(data.days['9999-12-31'].fatPercent ?? null).toBeNull()
    expect(changes.bodyFat).toBe(0)
  })

  it('the date check uses the given clock, not the wall clock', () => {
    const then = Date.parse('2025-01-01T12:00:00')
    const { changes } = mergeHealthData(base(), { steps: [{ date: '2026-11-02', count: 9000 }] }, then)
    expect(changes.steps).toBe(0) // after "today" for that clock
  })

  it('rejects a file over 50 MB before reading it', () => {
    expect(() => assertImportSize({ name: 'big.csv', size: MAX_IMPORT_BYTES + 1 })).toThrow(/50 MB/)
    expect(() => assertImportSize({ name: 'ok.csv', size: MAX_IMPORT_BYTES })).not.toThrow()
  })
})
