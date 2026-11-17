import { describe, expect, it } from 'vitest'
import { computeCoachedTargets } from './coachedProgram'
import { distributeWeekly, effectiveGoalRate, endDietBreakIfOver, highDayOffsets, startDietBreak, targetsForDate, UNIFORM } from './program'

const base = computeCoachedTargets({ currentBaseTdee: 2600, currentTrendWeight: 80, goalRatePctPerWeek: -0.5 })

describe('custom programs', () => {
  it('high days get the extra, the other days pay for it – the week stays the same', () => {
    const off = highDayOffsets([5, 6], 300) // weekend +300
    expect(off).toEqual([-120, -120, -120, -120, -120, 300, 300])
    expect(off.reduce((a, b) => a + b, 0)).toBe(0)
    const uneven = highDayOffsets([0, 2, 4], 250) // 750 over 4 days → 188/188/187/187
    expect(uneven.reduce((a, b) => a + b, 0)).toBe(0)
    expect(uneven.filter((v) => v < 0).sort((a, b) => a - b)).toEqual([-188, -188, -187, -187])
  })

  it('no high days, all days or 0 kcal → uniform', () => {
    expect(highDayOffsets([], 300)).toEqual(UNIFORM)
    expect(highDayOffsets([0, 1, 2, 3, 4, 5, 6], 300)).toEqual(UNIFORM)
    expect(highDayOffsets([5], 0)).toEqual(UNIFORM)
  })

  it('distributes into daily targets: protein and fat fixed, carbs move, weekly kcal unchanged', () => {
    const days = distributeWeekly(base, highDayOffsets([5, 6], 300))
    expect(days.every((d) => d.proteinG === base.proteinG && d.fatG === base.fatG)).toBe(true)
    expect(days[6].carbsG).toBe(base.carbsG + 75)
    expect(days[0].carbsG).toBe(base.carbsG - 30)
    expect(days.reduce((a, d) => a + d.kcal, 0)).toBe(base.kcal * 7)
  })

  it('keeps the current weekly sum when carb rounding does not divide evenly (+4 kcal for three days +250)', () => {
    const off = highDayOffsets([0, 2, 4], 250)
    expect(off).toEqual([250, -188, 250, -188, 250, -187, -187])
    const days = distributeWeekly(base, off)
    expect(base).toMatchObject({ kcal: 2171, carbsG: 232 })
    expect(days.map((d) => d.kcal)).toEqual([2423, 1983, 2423, 1983, 2423, 1983, 1983])
    expect(days.reduce((a, d) => a + d.kcal, 0)).toBe(base.kcal * 7 + 4)
  })

  it('never makes carbs negative', () => {
    const lowCarb = { ...base, carbsG: 20, kcal: 2000 }
    expect(distributeWeekly(lowCarb, highDayOffsets([6], 1200))[0].carbsG).toBe(0)
  })

  it('targets for a date follow its weekday', () => {
    const program = { highDays: [5, 6], extraKcal: 300 }
    expect(targetsForDate(base, program, '2026-11-14').kcal).toBe(base.kcal + 300)
    expect(targetsForDate(base, program, '2026-11-10').kcal).toBe(base.kcal - 120)
    expect(targetsForDate(base, undefined, '2026-11-14')).toBe(base)
  })
})

describe('diet break', () => {
  it('maintenance until the end, then back to the previous rate', () => {
    const b = startDietBreak(-0.5, 2, '2026-11-06')
    expect(b).toEqual({ until: '2026-11-20', resumeRate: -0.5 })
    expect(effectiveGoalRate(-0.5, b, '2026-11-19')).toBe(0)
    expect(effectiveGoalRate(-0.5, b, '2026-11-20')).toBe(-0.5)
    expect(endDietBreakIfOver(b, '2026-11-19')).toBeNull()
    expect(endDietBreakIfOver(b, '2026-11-20')).toEqual({ rate: -0.5 })
    expect(effectiveGoalRate(-0.25, undefined, '2026-11-06')).toBe(-0.25)
  })
})
