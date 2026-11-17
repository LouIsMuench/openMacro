import { parseNum } from './format'

/**
 * Key handling of the in-app numpad (components/Numpad). Pure: takes the current text and a key, returns the
 * new text. `fresh` means the field was just opened: the first digit replaces the old value (like a selected
 * input), while an operator continues from it ("150" → "150 ÷ ").
 */
export type NumpadKey = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | 'sep' | 'back' | 'clear' | '×' | '÷'

export interface NumpadState {
  value: string
  fresh: boolean
}

/** Last number of the text (after the last operator). */
const lastTerm = (v: string) => v.split(/[×÷*/:]/).at(-1) ?? ''

export function applyNumpadKey(state: NumpadState, key: NumpadKey, decimalSep: ',' | '.' = '.', maxLength = 24): NumpadState {
  let v = state.fresh && key !== '×' && key !== '÷' && key !== 'back' ? '' : state.value
  switch (key) {
    case 'clear':
      return { value: '', fresh: false }
    case 'back':
      if (state.fresh) return { value: '', fresh: false }
      // An operator is shown with spaces ("150 ÷ "): remove it as one.
      v = /\s[×÷]\s$/.test(v) ? v.slice(0, -3) : v.slice(0, -1)
      return { value: v, fresh: false }
    case '×':
    case '÷': {
      const base = v.trim().replace(/\s*[×÷*/:]\s*$/, '')
      return { value: `${base || '1'} ${key} `, fresh: false }
    }
    case 'sep': {
      const term = lastTerm(v)
      if (/[.,]/.test(term)) return { value: v, fresh: false } // one separator per number
      v = term.trim() === '' ? `${v}0${decimalSep}` : `${v}${decimalSep}`
      return { value: v.slice(0, maxLength), fresh: false }
    }
    default: {
      const term = lastTerm(v)
      // No leading zeros ("007" → "7"), but "0,5" stays.
      if (term.trim() === '0') v = v.slice(0, -1)
      if (v.length >= maxLength) return { value: v, fresh: false }
      return { value: v + key, fresh: false }
    }
  }
}

/** True when the text is a calculation ("150 ÷ 2"), not a plain number. */
export const isExpression = (s: string) => /[*×x/÷:]/i.test(s) && /\d/.test(s)

/** On leaving the field, a valid calculation becomes its result. */
export function resolveExpression(value: string): string {
  if (!isExpression(value)) return value
  const n = parseNum(value)
  return n == null ? value : String(n)
}
