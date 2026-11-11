import type { RefObject } from 'react'
import { t } from '../../i18n'
import { fmt1, parseNum } from '../../lib/format'

/** True when the text is a calculation ("150 ÷ 2"), not a plain number. */
export const isExpression = (s: string) => /[*×x/÷:]/i.test(s) && /\d/.test(s)

/**
 * × and ÷ next to an amount field: the phone's number pad has no * or /, so these insert the operator and keep
 * the keyboard open. "150 ÷ 2" then counts as 75 (lib/format parseNum).
 */
export function OperatorKeys({ value, onChange, input }: { value: string; onChange(v: string): void; input: RefObject<HTMLInputElement | null> }) {
  const add = (op: '×' | '÷') => {
    const base = value.trim().replace(/\s*[×÷*/:]\s*$/, '')
    onChange(`${base || '1'} ${op} `)
    requestAnimationFrame(() => {
      const el = input.current
      if (!el) return
      el.focus()
      el.setSelectionRange(el.value.length, el.value.length)
    })
  }
  return (
    <span className="flex shrink-0 gap-1">
      <button
        type="button"
        className="hit-44 grid h-8 w-8 place-items-center rounded-full bg-surface-2 text-body"
        aria-label={t('Multiply')}
        onClick={() => add('×')}
      >
        ×
      </button>
      <button
        type="button"
        className="hit-44 grid h-8 w-8 place-items-center rounded-full bg-surface-2 text-body"
        aria-label={t('Divide')}
        onClick={() => add('÷')}
      >
        ÷
      </button>
    </span>
  )
}

/** "= 75" after a calculation (nothing for plain numbers or invalid input). */
export function ExpressionResult({ value }: { value: string }) {
  if (!isExpression(value)) return null
  const n = parseNum(value)
  return (
    <span className="shrink-0 text-label tabular-nums text-muted" data-testid="amount-result">
      = {n == null ? '?' : fmt1(n)}
    </span>
  )
}

/** On leaving the field, a valid calculation becomes its result. */
export function resolveExpression(value: string): string {
  if (!isExpression(value)) return value
  const n = parseNum(value)
  return n == null ? value : String(n)
}
