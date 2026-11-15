import { type PointerEvent as ReactPointerEvent, useEffect, useRef, useState } from 'react'
import { t } from '../i18n'
import { portionLabel, portionsFor } from '../lib/foodLog'
import { fmt1, parseNum } from '../lib/format'
import type { FoodItem, Portion } from '../lib/types'
import { ExpressionResult, OperatorKeys, resolveExpression } from './drawer/OperatorKeys'
import { IconChevronDown } from './icons'
import { NumInput, useAppNumpad } from './Numpad'
import { Sheet } from './Sheet'
import { OptionTile } from './ui/OptionTile'

const whole = (p: Pick<Portion, 'label'>) => p.label === 'g' || p.label === 'ml'
export const unitText = (label: string) => (label === 'g' ? 'g' : portionLabel(label))

/** New amount in another unit with the same total weight (2 servings of 37.5 g → 75 g), rounded sensibly. */
export function convertAmount(amount: string, from: Portion, to: Portion): string {
  const grams = (parseNum(amount) ?? 0) * from.grams
  const q = grams > 0 ? grams / to.grams : to.label === 'g' ? 100 : 1
  return String(whole(to) ? Math.round(q) : Math.round(q * 10) / 10)
}

/**
 * − / + that repeats while held (faster after a moment). A press steps on pointer-down; the click that follows is
 * swallowed. Clicks without a pointer-down (TalkBack double-tap, switch access, Enter/Space) step once.
 */
export function StepButton({ label, onStep, children }: { label: string; onStep(times: number): void; children: string }) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const count = useRef(0)
  const pressed = useRef(false)
  const stop = () => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
  }
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current)
    },
    [],
  )
  const start = (e: ReactPointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    pressed.current = true
    count.current = 0
    onStep(1)
    const tick = () => {
      count.current++
      onStep(count.current > 12 ? 5 : 1)
      timer.current = setTimeout(tick, 80)
    }
    timer.current = setTimeout(tick, 400)
  }
  return (
    <button
      type="button"
      aria-label={label}
      className="pressable grid h-12 w-12 shrink-0 select-none place-items-center rounded-full bg-surface-2 text-value"
      onPointerDown={start}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onClick={() => {
        if (pressed.current) pressed.current = false
        else onStep(1)
      }}
    >
      {children}
    </button>
  )
}

/** Entering a nutrient instead of the amount (food detail "Enter in"): the field shows that value. */
export interface EnterByValue {
  value: string
  unit: string
  /** Accessible name of the field in this mode ("Calories", "Protein" …). */
  name: string
  step: number
  onChange(v: string): void
}

/**
 * The one amount input of the app (4.4 "Eingabefelder mit Einheit", [C-01]): `[−] [ number · unit ⌄ ] [+]`.
 * The unit is a button in the field when the food has more than one; switching keeps the weight.
 * Without steppers (tight rows) the field is compact.
 */
export function AmountField({
  food,
  amount,
  portion,
  onChange,
  label,
  steppers = true,
  name,
  ops = false,
  enterBy,
  autoOpen = false,
  className = '',
}: {
  food: Pick<FoodItem, 'portions' | 'defaultServing'>
  amount: string
  portion: Portion
  onChange(amount: string, portion: Portion): void
  /** Food name (numpad header, unit button name). */
  label: string
  steppers?: boolean
  /** Accessible name of the number field (default "Amount {label}"). */
  name?: string
  /** × / ÷ keys beside the number when the system keyboard is used. */
  ops?: boolean
  enterBy?: EnterByValue
  /** Focus the field when it appears, so the numpad is open at once (food page). */
  autoOpen?: boolean
  className?: string
}) {
  const options = portionsFor(food)
  const input = useRef<HTMLInputElement>(null)
  const appNumpad = useAppNumpad()
  const [unitsOpen, setUnitsOpen] = useState(false)
  const value = enterBy ? enterBy.value : amount
  const set = (v: string) => (enterBy ? enterBy.onChange(v) : onChange(v, portion))
  const unit = enterBy ? enterBy.unit : unitText(portion.label)
  const step = enterBy ? enterBy.step : whole(portion) ? 10 : 0.5
  const bump = (times: number, dir: 1 | -1) => {
    const now = parseNum(resolveExpression(value)) ?? 0
    set(String(Math.max(0, Math.round((now + dir * step * times) * 10) / 10)))
  }
  const big = steppers
  // biome-ignore lint/correctness/useExhaustiveDependencies: only when the field appears
  useEffect(() => {
    if (autoOpen) input.current?.focus({ preventScroll: true })
  }, [])

  return (
    <div className={`flex min-w-0 items-center gap-2 ${className}`}>
      {steppers && (
        <StepButton label={t('Less')} onStep={(n) => bump(n, -1)}>
          −
        </StepButton>
      )}
      <div
        className={`field flex min-w-0 flex-1 items-center gap-1.5 focus-within:border-focus focus-within:shadow-[0_0_0_1px_var(--color-focus)] ${big ? 'h-[52px]' : 'h-11 !px-2 !py-0'}`}
      >
        <NumInput
          ref={input}
          className={`h-11 w-full min-w-0 flex-1 bg-transparent text-right tabular-nums outline-none ${big ? 'text-value' : 'text-body'}`}
          value={value}
          aria-label={enterBy ? enterBy.name : (name ?? t('Amount {name}', { name: label }))}
          label={label}
          unit={unit}
          onChange={set}
          onFocus={(e) => e.target.select()}
          onBlur={() => set(resolveExpression(value))}
        />
        <ExpressionResult value={value} />
        {options.length > 1 && !enterBy ? (
          <button
            type="button"
            className="hit-44 flex shrink-0 items-center gap-0.5 whitespace-nowrap text-body text-muted"
            aria-haspopup="dialog"
            onClick={() => setUnitsOpen(true)}
          >
            {/* Name = visible unit + what the button changes ("serving, Unit Toast"). */}
            {unit}
            <span className="sr-only">, {t('Unit {name}', { name: label })}</span>
            <IconChevronDown width={16} height={16} />
          </button>
        ) : (
          <span className="shrink-0 whitespace-nowrap text-body text-muted">{unit}</span>
        )}
        {ops && !appNumpad && <OperatorKeys value={value} onChange={set} input={input} />}
      </div>
      {steppers && (
        <StepButton label={t('More')} onStep={(n) => bump(n, 1)}>
          +
        </StepButton>
      )}
      {options.length > 1 && (
        <Sheet open={unitsOpen} onClose={() => setUnitsOpen(false)} title={t('Unit')} size="auto">
          <div className="grid gap-2 px-4 py-3" role="radiogroup" aria-label={t('Unit {name}', { name: label })}>
            {options.map((o) => (
              <OptionTile
                key={o.label}
                selected={o.label === portion.label}
                title={unitText(o.label)}
                hint={whole(o) ? undefined : `${fmt1(o.grams)} g`}
                onClick={() => {
                  if (o.label !== portion.label) onChange(convertAmount(amount, portion, o), o)
                  setUnitsOpen(false)
                }}
              />
            ))}
          </div>
        </Sheet>
      )}
    </div>
  )
}
