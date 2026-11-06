import { describe, expect, it } from 'vitest'
import { computeCoachedTargets, initialExpenditure, mifflinStJeor, weeklyTargets } from './coachedProgram'
import { computeExpenditure } from './expenditure'
import { hasValidCalories } from './cleaning'
import { computeTrendWeight } from './weightTrend'
import { hasSeed, loadSeed } from './testing/seed'

describe('computeCoachedTargets', () => {
  it('cut −0.5 %/wk at 80 kg, 2600 kcal TDEE', () => {
    const t = computeCoachedTargets({ currentBaseTdee: 2600, currentTrendWeight: 80, goalRatePctPerWeek: -0.5 })
    // delta = (-0.005 · 80 · 7500) / 7 = -428.57
    expect(t.deltaKcal).toBeCloseTo(-428.571, 2)
    expect(t.kcal).toBe(2171)
    expect(t.proteinG).toBe(176) // 2.2 · 80
    expect(t.fatG).toBe(60) // max(56, 0.25·2171/9 = 60.3)
    expect(t.carbsG).toBe(232) // (2171 − 704 − 540) / 4 = 231.75
  })

  it('maintenance equals expenditure', () => {
    expect(computeCoachedTargets({ currentBaseTdee: 2500, currentTrendWeight: 75, goalRatePctPerWeek: 0 }).kcal).toBe(2500)
  })

  it('bulk +0.25 %/wk adds calories', () => {
    const t = computeCoachedTargets({ currentBaseTdee: 2500, currentTrendWeight: 70, goalRatePctPerWeek: 0.25 })
    expect(t.kcal).toBe(2688) // 2500 + 187.5
  })

  it('applies the 0.7 g/kg fat floor', () => {
    const t = computeCoachedTargets({ currentBaseTdee: 1500, currentTrendWeight: 100, goalRatePctPerWeek: 0 })
    expect(t.fatG).toBe(70) // floor 70 > 0.25·1500/9 = 41.7
  })

  it('never returns negative carbs', () => {
    const t = computeCoachedTargets({ currentBaseTdee: 1200, currentTrendWeight: 120, goalRatePctPerWeek: -1 })
    expect(t.carbsG).toBe(0)
  })

  it('is uniform across all 7 weekdays', () => {
    const week = weeklyTargets({ currentBaseTdee: 2400, currentTrendWeight: 80, goalRatePctPerWeek: -0.25 })
    expect(week).toHaveLength(7)
    expect(new Set(week.map((d) => JSON.stringify(d))).size).toBe(1)
  })
})

describe('onboarding expenditure (Mifflin-St Jeor)', () => {
  it('computes BMR and activity-scaled TDEE', () => {
    expect(mifflinStJeor({ sex: 'male', ageYears: 30, heightCm: 180, weightKg: 80 })).toBe(1780)
    expect(mifflinStJeor({ sex: 'female', ageYears: 30, heightCm: 165, weightKg: 60 })).toBeCloseTo(1320.25, 2)
    expect(initialExpenditure({ sex: 'male', ageYears: 30, heightCm: 180, weightKg: 80, activity: 'moderate' })).toBe(2759)
  })
})

describe.skipIf(!hasSeed)('end-to-end on local_seed.json', () => {
  it('produces plausible targets from the latest trend & expenditure', () => {
    const { days } = loadSeed()
    const tw = computeTrendWeight(
      days.map((d) => d.scaleWeight),
      { initialTrend: days[0].mfTrendWeight },
    )
    const { baseTdee } = computeExpenditure({
      trendWeight: tw,
      calories: days.map((d) => (hasValidCalories(d) ? d.calories : null)),
      steps: days.map((d) => d.steps),
      initialTdee: days[0].mfExpenditure!,
    })
    const t = computeCoachedTargets({
      currentBaseTdee: baseTdee.at(-1)!,
      currentTrendWeight: tw.at(-1)!,
      goalRatePctPerWeek: -0.5,
    })
    console.info(`[coachedProgram] TDEE ${baseTdee.at(-1)} kcal, trend ${tw.at(-1)} kg → cut target`, t)
    expect(t.kcal).toBeLessThan(baseTdee.at(-1)!)
    expect(4 * t.proteinG + 4 * t.carbsG + 9 * t.fatG).toBeGreaterThan(t.kcal - 10)
  })
})

describe('manual targets', () => {
  it('carbs fill the rest, never negative; delta against expenditure', async () => {
    const { manualTargets } = await import('./coachedProgram')
    expect(manualTargets({ kcal: 2200, proteinG: 160, fatG: 70 }, 2500)).toEqual({ kcal: 2200, proteinG: 160, fatG: 70, carbsG: 233, deltaKcal: -300 })
    expect(manualTargets({ kcal: 1000, proteinG: 200, fatG: 60 }).carbsG).toBe(0)
    expect(manualTargets({ kcal: 2000.4, proteinG: 150.6, fatG: 60 }).proteinG).toBe(151)
  })
})

describe('minimum fat share', () => {
  it('is the share at which 0.7 g/kg is reached, rounded up, at least 15 %', async () => {
    const { minFatShare, computeCoachedTargets } = await import('./coachedProgram')
    expect(minFatShare(80, 2000)).toBe(0.26) // 56 g × 9 = 504 kcal = 25.2 %
    expect(minFatShare(60, 3000)).toBe(0.15)
    expect(minFatShare(80, 0)).toBe(0.15)
    // At the minimum the share really sets the fat, not the floor:
    const t = computeCoachedTargets({ currentBaseTdee: 2000, currentTrendWeight: 80, goalRatePctPerWeek: 0, fatCalorieShare: 0.26 })
    expect(t.fatG).toBe(Math.round((0.26 * 2000) / 9))
  })
})
