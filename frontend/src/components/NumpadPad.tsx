import type { MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent, ReactNode } from 'react'
import { getLang, t } from '../i18n'
import { fmt1, parseNum } from '../lib/format'
import { applyNumpadKey, type NumpadKey } from '../lib/numpad'
import { haptic } from './motion'
import { useNumpad } from './Numpad'
import { useBackLayer } from './useBackLayer'

const keepFocus = (e: ReactPointerEvent | ReactMouseEvent) => e.preventDefault()

function Key({ k, children, className = '', label }: { k: NumpadKey | 'done'; children: ReactNode; className?: string; label?: string }) {
  const press = () => {
    const s = useNumpad.getState()
    if (!s.target) return
    if (k === 'done') {
      s.target.input.blur()
      return
    }
    haptic(5)
    const sep = getLang() === 'de' ? ',' : '.'
    const next = applyNumpadKey({ value: s.value, fresh: s.fresh }, k, sep)
    useNumpad.setState(next)
    s.target.set(next.value)
  }
  return (
    <button
      type="button"
      aria-label={label}
      className={`pressable grid h-12 place-items-center rounded-control text-value font-medium tabular-nums active:bg-surface-3 ${className}`}
      onPointerDown={keepFocus}
      onMouseDown={keepFocus}
      onClick={press}
    >
      {children}
    </button>
  )
}

/** The pad itself (see Numpad.tsx). */
export function NumpadPad() {
  const target = useNumpad((s) => s.target)
  const value = useNumpad((s) => s.value)
  useBackLayer(target != null, () => target?.input.blur())
  if (!target) return null
  const sep = getLang() === 'de' ? ',' : '.'
  const isCalc = /[×÷*/:]/.test(value) && /\d/.test(value)
  const result = isCalc ? parseNum(value) : null
  return (
    <div
      className="pb-safe sheet-material fixed inset-x-0 bottom-0 z-[55] mx-auto max-w-xl rounded-t-card border-t border-line px-3 pt-2 shadow-2xl"
      role="group"
      aria-label={t('Numpad')}
      onPointerDown={keepFocus}
      onMouseDown={keepFocus}
      data-testid="numpad"
    >
      <div className="flex items-baseline gap-2 px-1 pb-2">
        <span className="min-w-0 flex-1 truncate text-label text-muted">{target.label}</span>
        <span className="text-value font-semibold tabular-nums">{value || '0'}</span>
        {target.unit && <span className="text-label text-muted">{target.unit}</span>}
        {isCalc && <span className="text-label tabular-nums text-muted">= {result == null ? '?' : fmt1(result)}</span>}
      </div>
      <div className="grid grid-cols-4 gap-1.5 pb-2">
        <Key k="7">7</Key>
        <Key k="8">8</Key>
        <Key k="9">9</Key>
        <Key k="back" label={t('Delete last digit')} className="bg-surface-2 text-body font-semibold">
          ⌫
        </Key>
        <Key k="4">4</Key>
        <Key k="5">5</Key>
        <Key k="6">6</Key>
        {target.ops ? (
          <Key k="×" label={t('Multiply')} className="bg-surface-2">
            ×
          </Key>
        ) : (
          <span />
        )}
        <Key k="1">1</Key>
        <Key k="2">2</Key>
        <Key k="3">3</Key>
        {target.ops ? (
          <Key k="÷" label={t('Divide')} className="bg-surface-2">
            ÷
          </Key>
        ) : (
          <span />
        )}
        <Key k="sep" label={t('Decimal separator')}>
          {sep}
        </Key>
        <Key k="0">0</Key>
        <Key k="clear" label={t('Clear')} className="text-body text-muted">
          C
        </Key>
        <Key k="done" className="bg-accent text-body font-semibold text-on-accent">
          {t('Done')}
        </Key>
      </div>
    </div>
  )
}
