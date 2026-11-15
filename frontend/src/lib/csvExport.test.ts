import { describe, expect, it } from 'vitest'
import { emptyDay } from './appState'
import { cell, daysCsv, foodLogCsv } from './csvExport'
import type { FoodLogEntry } from './types'

describe('CSV export', () => {
  it('daily values with trend, expenditure and completeness', () => {
    const grid = [
      { ...emptyDay('2026-11-01'), scaleWeight: 80.25, calories: 2100, protein: 150, fat: 70, carbs: 220, steps: 9000, waterMl: 1500 },
      { ...emptyDay('2026-11-02'), calories: 500, isPartial: true },
    ]
    const out = daysCsv({ grid, trendWeight: [80.25, 80.2], baseTdee: [2500, 2501], stepInformedTdee: [2540, 2490] })
    const lines = out.replace('﻿', '').trim().split('\r\n')
    expect(out.startsWith('﻿')).toBe(true)
    expect(lines[0]).toBe(
      'date,scale_weight_kg,trend_weight_kg,body_fat_pct,expenditure_kcal,step_informed_expenditure_kcal,calories_kcal,protein_g,fat_g,carbs_g,steps,water_ml,complete',
    )
    expect(lines[1]).toBe('2026-11-01,80.25,80.25,,2500,2540,2100,150,70,220,9000,1500,yes')
    expect(lines[2]).toBe('2026-11-02,,80.2,,2501,2490,500,,,,,,partial')
  })

  it('food entries sorted, with quoting of commas and quotes', () => {
    const e = (id: string, date: string, time: string, foodName: string): FoodLogEntry => ({
      id,
      date,
      time,
      foodName,
      servingSize: 'g',
      servingQty: 80,
      servingWeightG: 1,
      calories: 298,
      protein: 11,
      carbs: 47,
      fat: 5,
      micros: {},
    })
    const lines = foodLogCsv([e('b', '2026-11-02', '08:00', 'Milch 1,5 %'), e('a', '2026-11-01', '12:00', 'Toast "XL"')])
      .replace('﻿', '')
      .trim()
      .split('\r\n')
    expect(lines[1]).toBe('2026-11-01,12:00,"Toast ""XL""",80,g,80,298,11,5,47,,')
    expect(lines[2]).toBe('2026-11-02,08:00,"Milch 1,5 %",80,g,80,298,11,5,47,,')
  })

  it('text that starts like a formula is prefixed, numbers stay numbers', () => {
    expect(cell('=1+1')).toBe("'=1+1")
    expect(cell('+49 123')).toBe("'+49 123")
    expect(cell('-2+3')).toBe("'-2+3")
    expect(cell('@SUM(A1)')).toBe("'@SUM(A1)")
    expect(cell('\t=1')).toBe("'\t=1")
    expect(cell('\r=1')).toBe(`"'\r=1"`) // prefix, then the usual quoting
    expect(cell('=HYPERLINK("x","y")')).toBe(`"'=HYPERLINK(""x"",""y"")"`)
    expect(cell(-5)).toBe('-5')
    expect(cell('Toast')).toBe('Toast')
    const line = foodLogCsv([
      {
        id: 'a',
        date: '2026-11-01',
        time: '08:00',
        foodName: '=cmd|"/c calc"!A1',
        servingSize: 'g',
        servingQty: 1,
        servingWeightG: 1,
        calories: -5,
        micros: {},
      } as FoodLogEntry,
    ])
      .replace('﻿', '')
      .trim()
      .split('\r\n')[1]
    expect(line.startsWith(`2026-11-01,08:00,"'=cmd|""/c calc""!A1",1,g,1,-5,`)).toBe(true)
  })
})
