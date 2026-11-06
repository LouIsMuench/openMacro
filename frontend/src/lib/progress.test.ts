import { describe, expect, it } from 'vitest'
import { createEmptyData, deriveSeries, initFromOnboarding } from './appState'
import { performCheckIn } from './checkIn'
import { currentTargets, latestBasis, macroProgress } from './progress'

describe('macro progress (adherence-neutral)', () => {
  it('never reports negative remaining or over', () => {
    expect(macroProgress(1500, 2000)).toEqual({ eaten: 1500, target: 2000, remaining: 500, over: 0, fraction: 0.75 })
    expect(macroProgress(2300, 2000)).toMatchObject({ remaining: 0, over: 300, fraction: 1 })
    expect(macroProgress(10, 0)).toMatchObject({ fraction: 0, remaining: 0, over: 10 })
    expect(macroProgress(-5, 100).fraction).toBe(0)
  })
})

describe('targets for display', () => {
  const d = initFromOnboarding(
    createEmptyData(),
    {
      sex: 'female',
      ageYears: 28,
      heightCm: 168,
      weightKg: 64,
      activity: 'light',
      goalRatePctPerWeek: 0,
      date: '2026-11-01',
    },
    1,
  )

  it('latest basis is the last expenditure and the last known trend weight', () => {
    expect(latestBasis({ baseTdee: [2000, 2010], trendWeight: [64, null] })).toEqual({ tdee: 2010, trendWeight: 64 })
    expect(latestBasis({ baseTdee: [], trendWeight: [64] })).toBeNull()
    expect(latestBasis({ baseTdee: [2000], trendWeight: [null] })).toBeNull()
  })

  it('derives provisional targets until the first check-in, then uses the stored ones', () => {
    const series = deriveSeries(d, '2026-11-03')
    const provisional = currentTargets(d, '2026-11-03', series)!
    expect(provisional.kcal).toBe(series.baseTdee.at(-1)) // maintenance goal → target = expenditure
    expect(provisional.proteinG).toBe(Math.round(2.2 * 64))
    expect(currentTargets(d, '2026-11-03')).toEqual(provisional) // series is optional

    const checkedIn = { ...performCheckIn(d, '2026-11-03', 2), settings: { ...d.settings, goalRatePctPerWeek: -1 } }
    expect(currentTargets(checkedIn, '2026-11-10')).toBe(checkedIn.targets)
  })
})

describe('manual targets mode', () => {
  it('overrides the coached and check-in targets', async () => {
    const { createEmptyData, initFromOnboarding } = await import('./appState')
    const { currentTargets } = await import('./progress')
    const d = initFromOnboarding(
      createEmptyData(),
      { sex: 'male', ageYears: 30, heightCm: 180, weightKg: 80, activity: 'light', goalRatePctPerWeek: 0, date: '2026-11-01' },
      1,
    )
    const m = { ...d, settings: { ...d.settings, manualTargets: { kcal: 2100, proteinG: 170, fatG: 65 } } }
    expect(currentTargets(m, '2026-11-02')).toMatchObject({ kcal: 2100, proteinG: 170, fatG: 65, carbsG: 209 })
    expect(currentTargets(d, '2026-11-02')!.kcal).not.toBe(2100)
  })
})

describe('the day after logging a food', () => {
  it('adds the food to what was eaten, neutral above the target', async () => {
    const { dayAfter } = await import('./progress')
    const r = dayAfter({ calories: 614, protein: 26, fat: 11, carbs: 94 }, { calories: 168, protein: 30 }, { kcal: 2017, proteinG: 191, fatG: 61, carbsG: 176 })
    expect(r.calories).toMatchObject({ before: 614, added: 168, after: 782, target: 2017 })
    expect(r.protein.after).toBe(56)
    expect(r.fat.added).toBe(0)
    expect(
      dayAfter({ calories: 2000, protein: 0, fat: 0, carbs: 0 }, { calories: 500 }, { kcal: 2017, proteinG: 1, fatG: 1, carbsG: 1 }).calories.fracAfter,
    ).toBe(1)
  })
})
