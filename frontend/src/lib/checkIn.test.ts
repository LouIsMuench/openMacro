import { describe, expect, it } from 'vitest'
import { createEmptyData, initFromOnboarding, upsertDay } from './appState'
import { computeCoachedTargets } from './coachedProgram'
import {
  checkInBasis,
  clampGoalRate,
  coachedTargetsFor,
  declineCheckIn,
  editCurrentGoal,
  endDietBreak,
  goalTypeOf,
  performCheckIn,
  previewCheckIn,
  startDietBreakOn,
  startGoal,
} from './checkIn'

const base = () =>
  initFromOnboarding(
    createEmptyData(),
    {
      sex: 'male',
      ageYears: 30,
      heightCm: 180,
      weightKg: 80,
      activity: 'moderate',
      goalRatePctPerWeek: -0.5,
      date: '2026-11-01',
    },
    1,
  )

describe('goal helpers', () => {
  it('classifies and clamps weekly rates', () => {
    expect(goalTypeOf(-0.5)).toBe('cut')
    expect(goalTypeOf(0)).toBe('maintain')
    expect(goalTypeOf(0.25)).toBe('bulk')
    expect(clampGoalRate('cut', -3)).toBe(-1.5)
    expect(clampGoalRate('cut', 0.5)).toBe(-0.1)
    expect(clampGoalRate('bulk', 0.333)).toBe(0.33)
    expect(clampGoalRate('maintain', 0.7)).toBe(0)
  })
})

describe('weekly check-in', () => {
  it('needs a trend weight and expenditure', () => {
    expect(checkInBasis(createEmptyData(), '2026-11-01')).toBeNull()
    expect(performCheckIn(createEmptyData(), '2026-11-01', 5)).toEqual(createEmptyData())
  })

  it('updates targets from current TDEE, trend weight and settings', () => {
    let d = upsertDay(base(), '2026-11-08', { scaleWeight: 79 })
    d = { ...d, settings: { ...d.settings, goalRatePctPerWeek: 0, proteinGPerKg: 2 } }
    const c = performCheckIn(d, '2026-11-08', 99)
    expect(c.targets).toMatchObject({ setOn: '2026-11-08', basisTdee: 2759, kcal: 2759, proteinG: 159 })
    expect(c.targets!.basisTrendWeight).toBeCloseTo(79.67, 2) // EWMA over the interpolated 80 → 79 kg week lags the scale
    expect(c.updatedAt).toBe(99)
  })
})

describe('check-in history', () => {
  it('records before/after and both bases; a second run the same day keeps the original before', () => {
    let d = upsertDay(base(), '2026-11-08', { scaleWeight: 79 })
    d = performCheckIn(d, '2026-11-08', 2)
    expect(d.checkIns).toHaveLength(1)
    expect(d.checkIns[0]).toMatchObject({ date: '2026-11-08', prevBasis: { trendWeight: 80, goalRate: -0.5 }, basis: { goalRate: -0.5 } })
    expect(d.checkIns[0].before).not.toBeNull() // onboarding targets
    expect(d.targets!.basisGoalRate).toBe(-0.5)

    const first = d.targets!
    d = performCheckIn({ ...d, settings: { ...d.settings, goalRatePctPerWeek: -0.75 } }, '2026-11-15', 3)
    expect(d.checkIns).toHaveLength(2)
    expect(d.checkIns[1].before!.kcal).toBe(first.kcal)
    expect(d.checkIns[1].prevBasis).toEqual({ tdee: first.basisTdee, trendWeight: first.basisTrendWeight, goalRate: -0.5 })

    const again = performCheckIn({ ...d, settings: { ...d.settings, goalRatePctPerWeek: -1 } }, '2026-11-15', 4)
    expect(again.checkIns).toHaveLength(2)
    expect(again.checkIns[1].before!.kcal).toBe(first.kcal)
    expect(again.checkIns[1].basis.goalRate).toBe(-1)
  })
})

describe('goal phases', () => {
  it('starting a goal closes the open phase at the current trend weight', () => {
    const d = upsertDay(base(), '2026-11-08', { scaleWeight: 79 })
    const open = d.goals.filter((g) => g.end == null)
    expect(open).toHaveLength(1)

    const next = startGoal(d, { rate: 0.25, goalWeight: 85 }, '2026-11-08', 7)
    expect(next.goals).toHaveLength(d.goals.length + 1)
    const [closed, started] = next.goals.slice(-2)
    expect(closed.end).toBe('2026-11-08')
    expect(closed.endWeight).toBeCloseTo(79.67, 2)
    expect(started).toMatchObject({ start: '2026-11-08', end: null, rate: 0.25, goalWeight: 85 })
    expect(started.startWeight).toBeCloseTo(79.67, 2)
    expect(next.settings.goalRatePctPerWeek).toBe(0.25)
    expect(next.updatedAt).toBe(7)
  })

  it('editing changes only the open phase', () => {
    const d = startGoal(base(), { rate: -0.5, goalWeight: 75 }, '2026-11-02', 2)
    const e = editCurrentGoal(d, { goalWeight: 74, rate: -0.75 }, '2026-11-02', 3)
    expect(e.goals.at(-1)).toMatchObject({ goalWeight: 74, rate: -0.75 })
    expect(e.goals.slice(0, -1)).toEqual(d.goals.slice(0, -1))
    expect(e.settings.goalRatePctPerWeek).toBe(-0.75)
    expect(editCurrentGoal(d, { goalWeight: 70 }, '2026-11-02', 4).settings.goalRatePctPerWeek).toBe(-0.5)
  })

  it('the closed phase ends where the new one starts', () => {
    let d = initFromOnboarding(
      createEmptyData(),
      {
        sex: 'male',
        ageYears: 30,
        heightCm: 180,
        weightKg: 90,
        activity: 'moderate',
        goalRatePctPerWeek: 0,
        date: '2026-10-01',
      },
      1,
    )
    d = upsertDay(d, '2026-10-10', { scaleWeight: 89 })
    const g = startGoal(d, { rate: -0.75, goalWeight: 82 }, '2026-10-10', 5)
    expect(g.goals).toHaveLength(2)
    expect(g.goals[0]).toMatchObject({ start: '2026-10-01', end: '2026-10-10', startWeight: 90 })
    expect(g.goals[0].endWeight).toBeCloseTo(g.goals[1].startWeight, 6)
    expect(g.goals[1]).toMatchObject({ start: '2026-10-10', end: null, rate: -0.75, goalWeight: 82 })
    expect(g.settings.goalRatePctPerWeek).toBe(-0.75)
  })

  it('a changed rate moves the stored targets at once, without a check-in', () => {
    let d = upsertDay(base(), '2026-11-08', { scaleWeight: 79 })
    d = performCheckIn(d, '2026-11-08', 2)
    const before = d.targets!
    const e = editCurrentGoal(d, { rate: -1 }, '2026-11-09', 3)
    const want = coachedTargetsFor(checkInBasis(e, '2026-11-09')!, e.settings, -1)
    expect(e.targets).toMatchObject({ kcal: want.kcal, carbsG: want.carbsG, basisGoalRate: -1 })
    expect(e.targets!.kcal).toBeLessThan(before.kcal)
    expect(e.targets!.setOn).toBe(before.setOn) // the check-in countdown is untouched
    expect(e.checkIns).toEqual(d.checkIns)
    // Only the rate moves them: a goal weight on its own leaves the targets exactly as they are.
    expect(editCurrentGoal(d, { goalWeight: 70 }, '2026-11-09', 4).targets).toEqual(before)
  })

  it('editing leaves the closed phase untouched', () => {
    let d = initFromOnboarding(
      createEmptyData(),
      {
        sex: 'female',
        ageYears: 30,
        heightCm: 165,
        weightKg: 70,
        activity: 'light',
        goalRatePctPerWeek: -0.5,
        date: '2026-10-01',
      },
      1,
    )
    d = startGoal(d, { rate: -0.5, goalWeight: 65 }, '2026-10-08')
    const e = editCurrentGoal(d, { goalWeight: 63, rate: -0.75 })
    expect(e.goals[0].goalWeight).toBeNull()
    expect(e.goals[1]).toMatchObject({ goalWeight: 63, rate: -0.75 })
    expect(e.settings.goalRatePctPerWeek).toBe(-0.75)
  })
})

describe('diet break', () => {
  it('check-ins during the break target maintenance; the first one after it returns to the old rate', () => {
    let d = upsertDay(base(), '2026-11-08', { scaleWeight: 79 }) // rate -0.5
    d = startDietBreakOn(d, 1, '2026-11-08', 2)
    expect(d.settings.dietBreak).toEqual({ until: '2026-11-15', resumeRate: -0.5 })
    expect(startDietBreakOn(d, 3, '2026-11-08')).toBe(d) // one at a time

    const during = performCheckIn(d, '2026-11-08', 3)
    expect(during.targets!.deltaKcal).toBe(0)
    expect(during.targets!.basisGoalRate).toBe(0)

    const after = performCheckIn(during, '2026-11-15', 4)
    expect(after.settings.dietBreak).toBeUndefined()
    expect(after.settings.goalRatePctPerWeek).toBe(-0.5)
    expect(after.targets!.deltaKcal).toBeLessThan(0)

    expect(endDietBreak(d, 5).settings.dietBreak).toBeUndefined()
  })
})

describe('check-in preview', () => {
  const stored = (d: ReturnType<typeof base>, today: string) => {
    const c = performCheckIn(d, today, 9)
    const { setOn: _s, basisTdee: _t, basisTrendWeight: _w, basisGoalRate: _g, ...targets } = c.targets!
    return { c, targets }
  }

  it('during a diet break previews maintenance, exactly what Apply stores', () => {
    let d = upsertDay(base(), '2026-11-08', { scaleWeight: 79 }) // rate -0.5
    d = startDietBreakOn(d, 1, '2026-11-08', 2)
    const p = previewCheckIn(d, '2026-11-10')!
    const { c, targets } = stored(d, '2026-11-10')
    expect(p.goalRate).toBe(0)
    expect(p.targets.deltaKcal).toBe(0)
    expect(p.targets).toEqual(targets)
    expect(p.basis).toEqual({ tdee: c.targets!.basisTdee, trendWeight: c.targets!.basisTrendWeight })
    expect(p.settings.dietBreak).toEqual(d.settings.dietBreak)
    expect(p.before).toEqual(c.checkIns.at(-1)!.before)
  })

  it('on the end date uses the resume rate and ends the break', () => {
    let d = upsertDay(base(), '2026-11-08', { scaleWeight: 79 })
    d = startDietBreakOn({ ...d, settings: { ...d.settings, goalRatePctPerWeek: 0 } }, 1, '2026-11-08', 2)
    d = { ...d, settings: { ...d.settings, dietBreak: { until: '2026-11-15', resumeRate: -0.75 } } }
    const p = previewCheckIn(d, '2026-11-15')!
    const { c, targets } = stored(d, '2026-11-15')
    expect(p.goalRate).toBe(-0.75)
    expect(p.settings.dietBreak).toBeUndefined()
    expect(p.settings.goalRatePctPerWeek).toBe(-0.75)
    expect(p.targets).toEqual(targets)
    expect(c.settings).toEqual(p.settings)
  })

  it('without a break uses the configured rate; a draft is previewed as if saved first', () => {
    const d = upsertDay(base(), '2026-11-08', { scaleWeight: 79 })
    const p = previewCheckIn(d, '2026-11-08')!
    expect(p.goalRate).toBe(-0.5)
    expect(p.settings).toBe(d.settings)
    expect(p.targets).toEqual(stored(d, '2026-11-08').targets)

    const draft = { proteinGPerKg: 1.6 }
    const withDraft = previewCheckIn(d, '2026-11-08', draft)!
    const saved = { ...d, settings: { ...d.settings, ...draft } }
    expect(withDraft.targets).toEqual(stored(saved, '2026-11-08').targets)
    expect(withDraft.targets.proteinG).not.toBe(p.targets.proteinG)
  })

  it('a program draft together with an active and with a just-ended diet break', () => {
    let d = upsertDay(base(), '2026-11-08', { scaleWeight: 79 }) // rate -0.5
    d = startDietBreakOn(d, 1, '2026-11-08', 2) // until 2026-11-15
    const draft = { proteinGPerKg: 1.6, fatCalorieShare: 0.3, program: { highDays: [5, 6], extraKcal: 200 } }
    const saved = { ...d, settings: { ...d.settings, ...draft } }

    const during = previewCheckIn(d, '2026-11-10', draft)!
    expect(during.goalRate).toBe(0)
    expect(during.targets.deltaKcal).toBe(0)
    expect(during.settings).toMatchObject({ ...draft, dietBreak: d.settings.dietBreak })
    expect(during.targets).toEqual(stored(saved, '2026-11-10').targets)

    const ended = previewCheckIn(d, '2026-11-15', draft)!
    const { c, targets } = stored(saved, '2026-11-15')
    expect(ended.goalRate).toBe(-0.5)
    expect(ended.targets.deltaKcal).toBeLessThan(0)
    expect(ended.settings.dietBreak).toBeUndefined()
    expect(ended.settings).toEqual(c.settings)
    expect(ended.targets).toEqual(targets)
  })

  it('uses a given basis instead of computing it; null without a basis', () => {
    const d = upsertDay(base(), '2026-11-08', { scaleWeight: 79 })
    const basis = { tdee: 2500, trendWeight: 70 }
    expect(previewCheckIn(d, '2026-11-08', null, basis)!.targets).toEqual(coachedTargetsFor(basis, d.settings, -0.5))
    expect(previewCheckIn(d, '2026-11-08', null, null)).toBeNull()
    expect(previewCheckIn(createEmptyData(), '2026-11-01')).toBeNull()
  })
})

describe('declining a program update', () => {
  it('keeps the targets, restarts the countdown and adds no history', () => {
    const d = base()
    const c = declineCheckIn(d, '2026-11-08', 5)
    expect(c.targets).toEqual({ ...d.targets, setOn: '2026-11-08' })
    expect(c.checkIns).toEqual(d.checkIns)
    expect(declineCheckIn({ ...d, targets: null }, '2026-11-08')).toEqual({ ...d, targets: null })
  })
})

describe('coachedTargetsFor', () => {
  it('builds the coached targets from basis, protein/fat preferences and rate', () => {
    const basis = { tdee: 2600, trendWeight: 80 }
    const t = coachedTargetsFor(basis, { proteinGPerKg: 2, fatCalorieShare: 0.3 }, -0.5)
    expect(t).toEqual(
      computeCoachedTargets({ currentBaseTdee: 2600, currentTrendWeight: 80, goalRatePctPerWeek: -0.5, proteinGPerKg: 2, fatCalorieShare: 0.3 }),
    )
    // -0.5 %/week of 80 kg = 0.4 kg/week = 3000 kcal/week → −429 kcal/day
    expect(t).toMatchObject({ kcal: 2171, proteinG: 160, fatG: 72, carbsG: 221 })
  })

  it('uses the given rate, not the one in the settings (diet break: 0)', () => {
    const t = coachedTargetsFor({ tdee: 2500, trendWeight: 70 }, { proteinGPerKg: 2.2, fatCalorieShare: 0.25 }, 0)
    expect(t.kcal).toBe(2500)
    expect(t.deltaKcal).toBe(0)
  })
})
