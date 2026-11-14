import { forwardRef, lazy, Suspense, useEffect, useImperativeHandle, useRef, useState, type InputHTMLAttributes } from 'react'
import { create } from 'zustand'
import { useStore } from '../store/useStore'

/**
 * In-app numpad for amounts: a number field (`NumInput`) on a touch device opens this panel instead of the
 * system keyboard (the input gets `inputMode="none"`, so it keeps focus, caret and hardware-keyboard typing).
 * The panel shows the field's label, value and the result of a calculation, so it may cover the field itself.
 * Back button, "Done" or tapping elsewhere closes it. Turned off under More → Keyboard ("system keyboard").
 */

export interface Target {
  id: string
  input: HTMLInputElement
  label: string
  unit?: string
  ops: boolean
  set(v: string): void
}

interface NumpadState {
  target: Target | null
  value: string
  fresh: boolean
}

export const useNumpad = create<NumpadState>()(() => ({ target: null, value: '', fresh: true }))

const coarse = typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches

/** App numpad is used on touch devices unless the user chose the system keyboard. */
export function useAppNumpad() {
  const choice = useStore((s) => s.settings.keyboard)
  return coarse && choice !== 'system'
}

type NumInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'inputMode' | 'defaultValue'> & {
  value: string
  onChange(v: string): void
  /** Shown in the numpad header (defaults to aria-label). */
  label?: string
  unit?: string
  /** × / ÷ keys on the pad (calculations like "150 ÷ 2"). */
  ops?: boolean
  /** Whole numbers only (system keyboard without a decimal key). */
  integer?: boolean
}

let nextId = 0

/** Number field that uses the in-app numpad on touch devices (drop-in for `<input inputMode="decimal">`). */
export const NumInput = forwardRef<HTMLInputElement, NumInputProps>(function NumInput(
  { value, onChange, label, unit, ops = true, integer = false, onFocus, onBlur, onClick, className = '', ...rest },
  ref,
) {
  const el = useRef<HTMLInputElement>(null)
  useImperativeHandle(ref, () => el.current!, [])
  const id = useRef(`num-${++nextId}`).current
  const pad = useAppNumpad()
  const active = useNumpad((s) => s.target?.id === id)
  const fresh = useNumpad((s) => s.target?.id === id && s.fresh)
  const onChangeRef = useRef(onChange)
  onChangeRef.current = onChange

  // Keep the pad's copy of the value current (the parent may change it: quick amounts, unit switch, ±).
  useEffect(() => {
    if (active && useNumpad.getState().value !== value) useNumpad.setState({ value })
  }, [active, value])
  // Field unmounted (drawer closed …) while the pad was open for it.
  useEffect(
    () => () => {
      if (useNumpad.getState().target?.id === id) useNumpad.setState({ target: null })
    },
    [id],
  )

  const openPad = () => {
    if (!el.current) return
    if (active) return useNumpad.setState({ fresh: true })
    useNumpad.setState({
      target: { id, input: el.current, label: label ?? rest['aria-label'] ?? '', unit, ops, set: (v) => onChangeRef.current(v) },
      value,
      fresh: true,
    })
    // Above the pad (about 300 px high) when possible.
    requestAnimationFrame(() => el.current?.scrollIntoView({ block: 'center', behavior: 'smooth' }))
  }

  return (
    <input
      {...rest}
      ref={el}
      value={value}
      inputMode={pad ? 'none' : integer ? 'numeric' : 'decimal'}
      // With the pad: no native selection, so no system menu (cut/copy/translate); "whole value selected" is our
      // own highlight, and the first key replaces the value (lib/numpad). Not readOnly: hardware keys keep working.
      data-fresh={fresh || undefined}
      className={pad ? `${className} [-webkit-touch-callout:none] data-[fresh]:rounded-control data-[fresh]:bg-select data-[fresh]:text-on-select` : className}
      onClick={(e) => {
        // Tapping the field (again) selects the whole value again (our highlight, not a native selection, which would
        // open the system menu), and reopens the pad if it was closed.
        if (pad) {
          openPad()
          e.currentTarget.setSelectionRange(value.length, value.length)
        }
        onClick?.(e)
      }}
      onChange={(e) => onChange(e.target.value)}
      onFocus={(e) => {
        if (pad) openPad()
        onFocus?.(e)
      }}
      onBlur={(e) => {
        if (useNumpad.getState().target?.id === id) useNumpad.setState({ target: null })
        onBlur?.(e)
      }}
    />
  )
})

/**
 * Number field that saves when it is left (settings): keeps its own draft and takes `initial` again whenever
 * the stored value changes.
 */
export function DraftNumInput({ initial, onCommit, ...rest }: Omit<NumInputProps, 'value' | 'onChange'> & { initial: string; onCommit(v: string): void }) {
  const [draft, setDraft] = useState(initial)
  useEffect(() => setDraft(initial), [initial])
  return <NumInput {...rest} value={draft} onChange={setDraft} onBlur={() => onCommit(draft)} />
}

const Pad = lazy(() => import('./NumpadPad').then((m) => ({ default: m.NumpadPad })))

/** Mounted once in App; the pad's code loads the first time a number field is focused. */
export function NumpadHost() {
  const open = useNumpad((s) => s.target != null)
  const [used, setUsed] = useState(open)
  if (open && !used) setUsed(true)
  return used ? (
    <Suspense fallback={null}>
      <Pad />
    </Suspense>
  ) : null
}
