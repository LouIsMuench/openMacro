import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { loadLang, setLang } from '../i18n'
import { errorText, fmt0, fmt1, fmtAmount, formatDate, formatDayLabel, kg1, parseNum, signed } from './format'

beforeAll(() => loadLang('de'))

describe('parseNum', () => {
  it('accepts decimal points and decimal commas', () => {
    expect(parseNum('85.5')).toBe(85.5)
    expect(parseNum('85,5')).toBe(85.5)
    expect(parseNum(' 0,25 ')).toBe(0.25)
    expect(parseNum('-1.5')).toBe(-1.5)
  })

  it('treats English thousands separators as grouping, not as decimals', () => {
    expect(parseNum('1,500')).toBe(1500)
    expect(parseNum('12,345,678')).toBe(12345678)
    expect(parseNum('1,500.5')).toBe(1500.5)
    expect(parseNum('1 500')).toBe(1500)
    // Not a thousands pattern → decimal comma
    expect(parseNum('1,50')).toBe(1.5)
    expect(parseNum('1234,5')).toBe(1234.5)
  })

  it('returns null for empty or invalid input', () => {
    expect(parseNum('')).toBeNull()
    expect(parseNum('   ')).toBeNull()
    expect(parseNum('abc')).toBeNull()
    expect(parseNum('1.2.3')).toBeNull()
  })
})

describe('German notation', () => {
  afterEach(() => setLang('en'))

  it('parses German thousands and decimals', () => {
    expect(parseNum('1.500', 'de')).toBe(1500)
    expect(parseNum('1.500,5', 'de')).toBe(1500.5)
    expect(parseNum('85,5', 'de')).toBe(85.5)
    expect(parseNum('85.5', 'de')).toBe(85.5) // a decimal point still works
    expect(parseNum('1,500', 'de')).toBe(1.5)
  })

  it('formats numbers, dates and relative days in German', () => {
    setLang('de')
    expect(fmt0(2618.4)).toBe('2.618')
    expect(fmt1(88.25)).toBe('88,3')
    expect(kg1(86)).toBe('86,0')
    expect(formatDate('2026-09-18', 'medium')).toBe('18. Sept. 2026')
    expect(formatDayLabel('2026-11-05', '2026-11-05')).toBe('Heute')
    expect(fmtAmount(1250, 'mg')).toBe('1.250 mg')
    expect(fmtAmount(3.24, 'mcg')).toBe('3,2 µg')
  })
})

describe('number formatting', () => {
  it('rounds and groups', () => {
    expect(fmt0(2618.4)).toBe('2,618')
    expect(fmt1(88.25)).toBe('88.3')
    expect(fmt1(88)).toBe('88')
    expect(kg1(86)).toBe('86.0')
    expect(fmt0(null)).toBe('–')
    expect(kg1(undefined)).toBe('–')
  })

  it('signs values with a typographic minus', () => {
    expect(signed(120)).toBe('+120')
    expect(signed(-45)).toBe('−45')
    expect(signed(0)).toBe('0')
    expect(signed(-0.25, (n) => n.toFixed(2))).toBe('−0.25')
  })

  it('prefixes zero with an optional symbol', () => {
    expect(signed(0, fmt0, '±')).toBe('±0')
    expect(signed(0.3, (n) => n.toFixed(2), '±')).toBe('+0.30')
    expect(signed(-0.3, (n) => n.toFixed(2), '±')).toBe('−0.30')
  })

  it('formats amounts with precision by size', () => {
    expect(fmtAmount(1250, 'mg')).toBe('1,250 mg')
    expect(fmtAmount(100, 'g')).toBe('100 g')
    expect(fmtAmount(45.26, 'mg')).toBe('45.3 mg')
    expect(fmtAmount(3.24, 'mg')).toBe('3.2 mg')
    expect(fmtAmount(0.456, 'mcg')).toBe('0.46 µg')
    expect(fmtAmount(0, 'g')).toBe('0 g')
  })

  it('turns anything thrown into a message', () => {
    expect(errorText(new Error('offline'))).toBe('offline')
    expect(errorText('bad')).toBe('bad')
    expect(errorText(404)).toBe('404')
    expect(errorText(undefined)).toBe('undefined')
  })
})

describe('dates', () => {
  it('formats ISO dates in the app styles', () => {
    expect(formatDate('2026-09-18', 'short')).toBe('Sep 18')
    expect(formatDate('2026-09-18', 'medium')).toBe('Sep 18, 2026')
    expect(formatDate('2026-09-18', 'weekday')).toBe('Fri, Sep 18')
    expect(formatDate('2026-09-18', 'month')).toBe('September 2026')
    expect(formatDate('2026-09-18', 'dayLetter')).toBe('F')
  })

  it('labels relative days', () => {
    expect(formatDayLabel('2026-11-05', '2026-11-05')).toBe('Today')
    expect(formatDayLabel('2026-11-04', '2026-11-05')).toBe('Yesterday')
    expect(formatDayLabel('2026-11-06', '2026-11-05')).toBe('Tomorrow')
    expect(formatDayLabel('2026-11-01', '2026-11-05')).toBe('Sun, Nov 1')
    // Across a DST switch (late October in Europe) the difference is still whole days.
    expect(formatDayLabel('2026-10-24', '2026-10-25')).toBe('Yesterday')
  })
})

describe('energy unit', () => {
  afterEach(async () => {
    const { setEnergyUnit } = await import('./format')
    setEnergyUnit('kcal')
  })
  it('converts kcal for display and back for input; data stays kcal', async () => {
    const { setEnergyUnit, fmtE, roundE, fromEnergy, toEnergy, eu } = await import('./format')
    const { t } = await import('../i18n')
    expect(fmtE(2000)).toBe('2,000')
    setEnergyUnit('kJ')
    expect(eu()).toBe('kJ')
    expect(fmtE(2000)).toBe('8,368')
    expect(roundE(100)).toBe(418)
    expect(toEnergy(null)).toBeNull()
    expect(Math.round(fromEnergy(8368))).toBe(2000)
    expect(t('{n} {unit} at {time}', { n: 5, time: '08:00' })).toBe('5 kJ at 08:00')
  })
})

describe('amounts with × and ÷', () => {
  it('evaluates simple products and quotients left to right', () => {
    expect(parseNum('150/2')).toBe(75)
    expect(parseNum('2*80')).toBe(160)
    expect(parseNum('3 × 1.5')).toBe(4.5)
    expect(parseNum('500 ÷ 4')).toBe(125)
    expect(parseNum('400/3')).toBe(133.333)
    expect(parseNum('2x37.5')).toBe(75)
    expect(parseNum('3 × 1,5', 'de')).toBe(4.5)
    expect(parseNum('1.000 / 4', 'de')).toBe(250)
    expect(parseNum('2*80/4')).toBe(40)
  })
  it('rejects malformed input and division by zero', () => {
    expect(parseNum('5/')).toBeNull()
    expect(parseNum('*3')).toBeNull()
    expect(parseNum('5/0')).toBeNull()
    expect(parseNum('abc*2')).toBeNull()
  })
})

describe('weight unit (kg / lb)', () => {
  afterEach(async () => {
    const { setUnitSystem } = await import('./format')
    setUnitSystem('metric')
    setLang('en')
  })

  it('shows and reads weights in the chosen unit; data stays in kg', async () => {
    const { setUnitSystem, fmtW, fmtW1, fromW, toW, wu, perW } = await import('./format')
    const { t } = await import('../i18n')
    expect([wu(), fmtW(80), fmtW1(80)]).toEqual(['kg', '80.0', '80'])
    setUnitSystem('imperial')
    expect([wu(), fmtW(80), fmtW1(-0.5)]).toEqual(['lb', '176.4', '-1.1'])
    expect(fromW(176.4)).toBeCloseTo(80.0137, 3)
    expect(toW(null)).toBeNull()
    expect(perW(2.2)).toBeCloseTo(0.998, 3)
    expect(t('{n} {wu} lean', { n: fmtW(60) })).toBe('132.3 lb lean')
    setLang('de')
    expect(t('{n} {wu} lean', { n: fmtW(60) })).toBe('132,3 lb fettfrei')
    setUnitSystem('metric')
    expect(t('{n} {wu} lean', { n: fmtW(60) })).toBe('60,0 kg fettfrei')
  })
})
