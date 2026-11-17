import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { ConfirmSheet, DiscardSheet } from '../ConfirmSheet'
import { IconInfo } from '../icons'
import { Segmented } from '../Segmented'
import { FieldError, FieldLabel } from './FieldLabel'
import { ListRow } from './ListRow'
import { NameForm } from './NameForm'
import { ProgressBar, targetShares } from './ProgressBar'

const noop = () => {}

describe('ListRow and Segmented stay unchanged for existing callers', () => {
  it('ListRow without a control', () => {
    expect(renderToStaticMarkup(createElement(ListRow, { title: 'Title', subtitle: 'Sub', value: '3', onClick: noop }))).toMatchInlineSnapshot(
      `"<button type="button" class="flex min-h-14 w-full items-center gap-4 px-4 py-3 text-left active:bg-surface-2"><span class="min-w-0 flex-1"><span class="block text-body">Title</span><span class="block text-label text-muted">Sub</span></span><span class="shrink-0 text-label text-muted tabular-nums">3</span><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="shrink-0 text-muted"><path d="M9 6l6 6-6 6"></path></svg></button>"`,
    )
    expect(renderToStaticMarkup(createElement(ListRow, { title: 'Title', onClick: noop, chevron: false }))).toMatchInlineSnapshot(
      `"<button type="button" class="flex min-h-14 w-full items-center gap-4 px-4 py-3 text-left active:bg-surface-2"><span class="min-w-0 flex-1"><span class="block text-body">Title</span></span></button>"`,
    )
  })

  it('Segmented with plain options', () => {
    const options = [
      ['a', 'A'],
      ['b', 'B'],
    ] as const
    expect(renderToStaticMarkup(createElement(Segmented<'a' | 'b'>, { value: 'b', options, onChange: noop, label: 'L' }))).toMatchInlineSnapshot(
      `"<div class="segmented hit-44 relative grid h-9 grid-flow-col auto-cols-fr rounded-control bg-surface-2 p-0.5 text-body w-fit " role="radiogroup" aria-label="L"><span aria-hidden="true" class="segmented-thumb pointer-events-none absolute inset-y-0.5 left-0.5 rounded-[calc(var(--radius-control)-2px)] bg-surface transition-transform duration-[var(--motion-base)] ease-[var(--ease-spring)] " style="width:calc((100% - 0.25rem) / 2);transform:translateX(100%)"></span><button type="button" role="radio" aria-checked="false" class="hit-44 relative h-8 whitespace-nowrap rounded-control px-2 text-muted">A</button><button type="button" role="radio" aria-checked="true" class="hit-44 relative h-8 whitespace-nowrap rounded-control px-2 font-semibold text-text">B</button></div>"`,
    )
    expect(
      renderToStaticMarkup(
        createElement(Segmented<'a' | 'b'>, { value: 'a', options, onChange: noop, label: 'L', stretch: true, size: 'sm', tone: 'select', className: 'mt-2' }),
      ),
    ).toMatchInlineSnapshot(
      `"<div class="segmented hit-44 relative grid h-9 grid-flow-col auto-cols-fr rounded-control bg-surface-2 p-0.5 text-label w-full mt-2" role="radiogroup" aria-label="L"><span aria-hidden="true" class="segmented-thumb pointer-events-none absolute inset-y-0.5 left-0.5 rounded-[calc(var(--radius-control)-2px)] chip-selected transition-transform duration-[var(--motion-base)] ease-[var(--ease-spring)] " style="width:calc((100% - 0.25rem) / 2);transform:translateX(0%)"></span><button type="button" role="radio" aria-checked="true" class="hit-44 relative h-8 whitespace-nowrap rounded-control px-3 font-semibold text-on-select">A</button><button type="button" role="radio" aria-checked="false" class="hit-44 relative h-8 whitespace-nowrap rounded-control px-3 text-muted">B</button></div>"`,
    )
  })
})

describe('ListRow with a control', () => {
  it('is a plain row (no button around the control), without value and chevron', () => {
    const html = renderToStaticMarkup(createElement(ListRow, { title: 'Title', value: '3', control: createElement('button', { type: 'button' }, 'C') }))
    expect(html).toBe(
      '<div class="flex min-h-14 w-full items-center gap-4 px-4 py-3"><span class="min-w-0 flex-1"><span class="block text-body">Title</span></span><button type="button">C</button></div>',
    )
  })
})

describe('Segmented option extras', () => {
  it('disables an option and gives it its own accessible name', () => {
    const options = [
      ['a', 'g', { name: 'grams' }],
      ['b', 'P', { disabled: true }],
    ] as const
    const html = renderToStaticMarkup(createElement(Segmented<'a' | 'b'>, { value: 'a', options, onChange: noop, label: 'L' }))
    expect(html).toContain(
      'aria-checked="true" class="hit-44 relative h-8 whitespace-nowrap rounded-control px-2 font-semibold text-text"><span aria-hidden="true">g</span><span class="sr-only">grams</span></button>',
    )
    expect(html).toContain(
      'aria-checked="false" disabled="" class="hit-44 relative h-8 whitespace-nowrap rounded-control px-2 text-muted disabled:opacity-40">P</button>',
    )
  })
})

describe('targetShares (overshoot scale of the target bars)', () => {
  // The hand-made bars today: scale = max(amount, target, 1e-9) * k; fill = min(1, amount / scale); mark = target / scale.
  const old = (amount: number, target: number | undefined, k: number) => {
    const scale = Math.max(amount, target ?? 0, 1e-9) * k
    return { fraction: Math.min(1, amount / scale), marker: target == null ? undefined : target / scale }
  }
  it.each([
    [50, 100, 1.15],
    [200, 100, 1.15],
    [0, 0, 1.15],
    [30, 30, 1.1],
    [80, 20, 1.1],
  ])('amount %d, target %d, scale %d', (amount, target, k) => {
    const { fraction, marker } = targetShares(amount, target, k)
    expect({ fraction: Math.min(1, fraction), marker }).toEqual(old(amount, target, k))
  })
  it('has no mark without a target', () => {
    expect(targetShares(50, undefined, 1.1)).toEqual({ fraction: 50 / (50 * 1.1) })
    expect(targetShares(0, null, 1.1)).toEqual({ fraction: 0 })
  })
})

describe('ProgressBar', () => {
  const render = (props: Parameters<typeof ProgressBar>[0]) => renderToStaticMarkup(createElement(ProgressBar, props))

  it('scale fill, clamped, with a clamped line mark', () => {
    expect(render({ fraction: 1.4, color: 'var(--color-protein)', marker: 1.3 })).toBe(
      '<span aria-hidden="true" class="relative block h-2"><span class="absolute inset-0 block overflow-hidden rounded-full bg-track"><span class="block h-full w-full origin-left rounded-full transition-transform duration-[var(--motion-base)] ease-[var(--ease-spring)]" style="transform:scaleX(1);background:var(--color-protein)"></span></span><span class="absolute top-0 h-full w-0.5 bg-text/55" style="left:100%"></span></span>',
    )
    expect(render({ fraction: -0.2, color: 'var(--color-text)', animate: false, className: 'h-[3px] w-6' })).toBe(
      '<span aria-hidden="true" class="relative block h-[3px] w-6"><span class="absolute inset-0 block overflow-hidden rounded-full bg-track"><span class="block h-full w-full origin-left rounded-full" style="transform:scaleX(0);background:var(--color-text)"></span></span></span>',
    )
  })

  it('width fill on surface-3 with a pin mark (nutrient bars)', () => {
    expect(
      render({ fraction: 0.5, marker: 0.8, color: 'var(--color-fat)', fill: 'width', track: 'surface-3', markerStyle: 'pin', className: 'mt-1 h-1.5' }),
    ).toBe(
      '<span aria-hidden="true" class="relative block mt-1 h-1.5"><span class="absolute inset-0 block overflow-hidden rounded-full bg-surface-3"><span class="block h-full rounded-full" style="width:50%;background:var(--color-fat)"></span></span><span class="absolute -inset-y-0.5 w-0.5 rounded-full bg-text" style="left:80%"></span></span>',
    )
  })

  it('goal mark (overview target track)', () => {
    expect(render({ fraction: 0.5, marker: 1 / 1.2, color: 'var(--color-carbs)', markerStyle: 'goal', className: 'h-1.5' })).toContain(
      'class="absolute -inset-y-0.5 w-0.5 -translate-x-1/2 rounded-full bg-text/75 outline-1 outline-surface" style="left:83.33333333333334%"',
    )
  })
})

describe('DiscardSheet', () => {
  it('is the "Discard changes?" confirm with "Keep editing" as the main button', () => {
    const calls: string[] = []
    const el = DiscardSheet({ open: true, onClose: () => calls.push('close'), onDiscard: () => calls.push('discard') })
    expect(el.type).toBe(ConfirmSheet)
    const p = el.props as Parameters<typeof ConfirmSheet>[0]
    expect([p.title, p.confirmLabel, p.cancelLabel, p.safe, p.open]).toEqual(['Discard changes?', 'Discard', 'Keep editing', 'cancel', true])
    p.onCancel()
    expect(calls).toEqual(['close'])
    p.onConfirm()
    expect(calls).toEqual(['close', 'close', 'discard'])
  })
  it('asks "Discard draft?" for a draft', () => {
    const el = DiscardSheet({ open: false, onClose: noop, onDiscard: noop, draft: true })
    expect((el.props as Parameters<typeof ConfirmSheet>[0]).title).toBe('Discard draft?')
  })
})

describe('NameForm', () => {
  const submit = (props: Parameters<typeof NameForm>[0]) =>
    (NameForm(props).props as { onSubmit(e: { preventDefault(): void }): void }).onSubmit({ preventDefault: noop })

  it('renders like the plate form; Save is off while empty', () => {
    expect(renderToStaticMarkup(createElement(NameForm, { value: ' ', onChange: noop, onSubmit: noop, placeholder: 'Meal name, e.g. Breakfast' }))).toBe(
      '<form class="flex gap-2"><input class="field" placeholder="Meal name, e.g. Breakfast" aria-label="Meal name" autofocus="" value=" "/><button type="submit" class="btn" disabled="">Save</button></form>',
    )
    expect(renderToStaticMarkup(createElement(NameForm, { value: '', onChange: noop, onSubmit: noop, className: 'mx-5 mt-3', disableWhenEmpty: false }))).toBe(
      '<form class="flex gap-2 mx-5 mt-3"><input class="field" aria-label="Meal name" autofocus="" value=""/><button type="submit" class="btn">Save</button></form>',
    )
  })
  it('submits the trimmed name, never an empty one', () => {
    const got: string[] = []
    submit({ value: '  Lunch ', onChange: noop, onSubmit: (n) => got.push(n) })
    submit({ value: '   ', onChange: noop, onSubmit: (n) => got.push(n) })
    expect(got).toEqual(['Lunch'])
  })
})

describe('FieldLabel and FieldError', () => {
  it('label variant (food editor) and body variant (recipe builder)', () => {
    expect(renderToStaticMarkup(createElement(FieldLabel, { text: 'Name', required: true }))).toBe(
      '<span class="mb-1 flex items-baseline justify-between gap-2 text-label text-muted "><span class="min-w-0 truncate">Name</span><span>required</span></span>',
    )
    expect(renderToStaticMarkup(createElement(FieldLabel, { text: 'Recipe Name', required: true, variant: 'body' }))).toBe(
      '<span class="mb-1.5 flex justify-between text-body font-medium ">Recipe Name<span class="text-label font-normal text-muted">Required</span></span>',
    )
  })
  it('error line: announced span by default, plain paragraph on request, nothing without text', () => {
    const icon = renderToStaticMarkup(createElement(IconInfo, { width: 16, height: 16, className: 'mt-px shrink-0' }))
    expect(renderToStaticMarkup(createElement(FieldError, { text: 'Oops' }))).toBe(
      `<span role="alert" class="mt-1 flex items-start gap-1.5 text-label">${icon}Oops</span>`,
    )
    expect(renderToStaticMarkup(createElement(FieldError, { text: 'Oops', as: 'p', alert: false, className: 'mt-2' }))).toBe(
      `<p class="mt-2 flex items-start gap-1.5 text-label">${icon}Oops</p>`,
    )
    expect(renderToStaticMarkup(createElement(FieldError, { text: null }))).toBe('')
  })
})
