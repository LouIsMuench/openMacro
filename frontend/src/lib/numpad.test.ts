import { describe, expect, it } from 'vitest'
import { applyNumpadKey, isExpression, type NumpadKey, type NumpadState, resolveExpression } from './numpad'

const press = (start: NumpadState, keys: NumpadKey[], sep: ',' | '.' = ',') => keys.reduce((s, k) => applyNumpadKey(s, k, sep), start).value

describe('numpad', () => {
  it('first digit replaces the shown value, later ones append', () => {
    expect(press({ value: '100', fresh: true }, ['1', '5', '0'])).toBe('150')
  })

  it('an operator continues from the shown value', () => {
    expect(press({ value: '150', fresh: true }, ['÷', '2'])).toBe('150 ÷ 2')
    expect(press({ value: '', fresh: false }, ['×', '3'])).toBe('1 × 3')
    expect(press({ value: '150 ÷ ', fresh: false }, ['×'])).toBe('150 × ')
  })

  it('decimal separator: leading zero, only once per number', () => {
    expect(press({ value: '', fresh: false }, ['sep', '5'])).toBe('0,5')
    expect(press({ value: '', fresh: false }, ['1', 'sep', 'sep', '5'], '.')).toBe('1.5')
    expect(press({ value: '1,5', fresh: false }, ['×', 'sep', '5'])).toBe('1,5 × 0,5')
  })

  it('no leading zeros', () => {
    expect(press({ value: '', fresh: false }, ['0', '0', '7'])).toBe('7')
    expect(press({ value: '', fresh: false }, ['0', 'sep', '0', '5'])).toBe('0,05')
  })

  it('backspace removes a character or a whole operator; on a fresh field it clears', () => {
    expect(press({ value: '150', fresh: false }, ['back'])).toBe('15')
    expect(press({ value: '150 ÷ ', fresh: false }, ['back'])).toBe('150')
    expect(press({ value: '150', fresh: true }, ['back'])).toBe('')
    expect(press({ value: '150', fresh: false }, ['clear'])).toBe('')
  })

  it('caps the length', () => {
    const s = applyNumpadKey({ value: '9'.repeat(24), fresh: false }, '9')
    expect(s.value).toHaveLength(24)
  })
})

describe('calculations in amount fields', () => {
  it('isExpression: an operator and a digit', () => {
    expect(isExpression('150 ÷ 2')).toBe(true)
    expect(isExpression('2*80')).toBe(true)
    expect(isExpression('3 X 2')).toBe(true)
    expect(isExpression('500:4')).toBe(true)
    expect(isExpression('150')).toBe(false)
    expect(isExpression('1,5')).toBe(false)
    expect(isExpression('× ')).toBe(false)
    expect(isExpression('')).toBe(false)
  })

  it('resolveExpression: a valid calculation becomes its result, anything else stays', () => {
    expect(resolveExpression('150 ÷ 2')).toBe('75')
    expect(resolveExpression('3 × 1.5')).toBe('4.5')
    expect(resolveExpression('150')).toBe('150')
    expect(resolveExpression('5 ÷ 0')).toBe('5 ÷ 0')
    expect(resolveExpression('150 ÷ ')).toBe('150 ÷ ')
    expect(resolveExpression('')).toBe('')
  })
})
