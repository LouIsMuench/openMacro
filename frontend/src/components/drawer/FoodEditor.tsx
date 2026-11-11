import { useState } from 'react'
import { todayISO } from '../../lib/dates'
import { kcalFromMacros } from '../../lib/foodLog'
import { eu, fromEnergy, parseNum, roundE } from '../../lib/format'
import type { FoodItem, Portion } from '../../lib/types'
import { newId } from '../../store/useStore'
import { IconPlus, IconTrash } from '../icons'
import { t } from '../../i18n'

const numField = (label: string, value: string, set: (v: string) => void, extra = '') => (
  <label className="block">
    <span className={`mb-1 block text-label text-muted ${extra}`}>{label}</span>
    <input className="field text-right tabular-nums" inputMode="decimal" value={value} onChange={(e) => set(e.target.value)} placeholder="0" />
  </label>
)

/** Custom food: nutrients per 100 g, own units (Portion, Scheibe …), optional ml and barcode. */
export function CustomFoodEditor({
  barcode = '',
  initial,
  onSave,
  onCancel,
}: {
  barcode?: string
  initial?: FoodItem
  onSave(f: FoodItem): void
  onCancel(): void
}) {
  const s = (v: number | null | undefined) => (v == null ? '' : String(v))
  const ml = initial?.portions?.find((u) => u.label === 'ml')
  const [name, setName] = useState(initial?.name ?? '')
  const [brand, setBrand] = useState(initial?.brand ?? '')
  const [code, setCode] = useState(initial?.barcode ?? barcode)
  // Energy is typed in the chosen unit (kcal / kJ) and stored in kcal.
  const [kcal, setKcal] = useState(s(initial?.per100g?.calories == null ? null : roundE(initial.per100g.calories)))
  const [p, setP] = useState(s(initial?.per100g?.protein))
  const [c, setC] = useState(s(initial?.per100g?.carbs))
  const [f, setF] = useState(s(initial?.per100g?.fat))
  const [units, setUnits] = useState<{ label: string; grams: string }[]>(
    initial
      ? (initial.portions ?? []).filter((u) => u.label !== 'ml').map((u) => ({ label: u.label, grams: String(u.grams) }))
      : [{ label: 'serving', grams: '100' }],
  )
  const [liquid, setLiquid] = useState(!!ml)
  const [density, setDensity] = useState(ml ? String(ml.grams) : '1')

  const macrosKcal = kcalFromMacros(parseNum(p) ?? 0, parseNum(c) ?? 0, parseNum(f) ?? 0)
  const typed = parseNum(kcal)
  const calories = typed != null ? Math.round(fromEnergy(typed)) : macrosKcal
  const portions: Portion[] = units
    .map((u) => ({ label: u.label.trim(), grams: parseNum(u.grams) ?? 0 }))
    .filter((u) => u.label && u.label !== 'g' && u.grams > 0)
  if (liquid && (parseNum(density) ?? 0) > 0) portions.push({ label: 'ml', grams: parseNum(density)! })
  const valid = name.trim().length > 0 && calories >= 0

  return (
    <form
      className="space-y-3 p-4"
      onSubmit={(e) => {
        e.preventDefault()
        if (!valid) return
        const first = portions[0]
        onSave({
          ...(initial ?? {}),
          id: initial?.id ?? newId(),
          name: name.trim(),
          brand: brand.trim() || undefined,
          barcode: code.replace(/\D/g, '') || undefined,
          source: 'custom',
          logCount: initial?.logCount ?? 0,
          lastLogged: initial?.lastLogged ?? todayISO(),
          per100g: { ...(initial?.per100g ?? {}), calories, protein: parseNum(p) ?? 0, carbs: parseNum(c) ?? 0, fat: parseNum(f) ?? 0 },
          portions,
          // Default: one of the first unit (e.g. "1 serving"), otherwise 100 g.
          defaultServing: first
            ? { label: first.label, qty: first.label === 'ml' ? 250 : 1, grams: first.label === 'ml' ? 250 * first.grams : first.grams }
            : { label: 'g', qty: 100, grams: 100 },
        })
      }}
    >
      <h3 className="font-semibold">{initial ? t('Edit Food') : t('Custom Food')}</h3>
      <input className="field" placeholder={t('Name')} value={name} onChange={(e) => setName(e.target.value)} autoFocus />
      <div className="grid grid-cols-2 gap-2">
        <input className="field" placeholder={t('Brand (optional)')} value={brand} onChange={(e) => setBrand(e.target.value)} />
        <input className="field" placeholder={t('Barcode (optional)')} inputMode="numeric" value={code} onChange={(e) => setCode(e.target.value)} />
      </div>
      <p className="text-label text-muted">{t('Nutrition per 100 g')}</p>
      <div className="grid grid-cols-4 gap-2">
        {numField(t('Protein'), p, setP, '!text-protein')}
        {numField(t('Carbs'), c, setC, '!text-carbs')}
        {numField(t('Fat'), f, setF, '!text-fat')}
        <label className="block">
          <span className="mb-1 block text-label text-muted">{eu()}</span>
          <input
            className="field text-right tabular-nums"
            inputMode="decimal"
            value={kcal}
            onChange={(e) => setKcal(e.target.value)}
            placeholder={String(roundE(macrosKcal))}
          />
        </label>
      </div>

      <div className="space-y-1.5">
        <p className="text-label text-muted">{t('Units (weight of one unit) – grams are always available')}</p>
        {units.map((u, i) => (
          <div key={i} className="flex items-center gap-2">
            <input
              className="field !py-1.5"
              placeholder={t('e.g. slice')}
              value={u.label}
              aria-label={t('Unit')}
              onChange={(e) => setUnits(units.map((x, k) => (k === i ? { ...x, label: e.target.value } : x)))}
            />
            <span className="text-label text-muted">=</span>
            <input
              className="field !w-20 !py-1.5 text-right tabular-nums"
              inputMode="decimal"
              value={u.grams}
              aria-label={t('Grams per {name}', { name: u.label || t('unit') })}
              onChange={(e) => setUnits(units.map((x, k) => (k === i ? { ...x, grams: e.target.value } : x)))}
            />
            <span className="text-label text-muted">g</span>
            <button type="button" className="p-1 text-muted" onClick={() => setUnits(units.filter((_, k) => k !== i))} aria-label={t('Remove unit')}>
              <IconTrash width={16} height={16} />
            </button>
          </div>
        ))}
        <button type="button" className="flex items-center gap-1 text-label text-muted" onClick={() => setUnits([...units, { label: '', grams: '' }])}>
          <IconPlus width={16} height={16} />
          {t('Add unit')}
        </button>
        <label className="flex items-center gap-2 pt-1 text-body">
          <input type="checkbox" checked={liquid} onChange={(e) => setLiquid(e.target.checked)} className="h-4 w-4 accent-[var(--color-accent)]" />
          {t('Liquid – log in ml')}
          {liquid && (
            <span className="ml-auto flex items-center gap-1 text-label text-muted">
              1 ml =
              <input
                className="field !w-16 !py-1 text-right"
                inputMode="decimal"
                value={density}
                onChange={(e) => setDensity(e.target.value)}
                aria-label={t('Grams per ml')}
              />
              g
            </span>
          )}
        </label>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <button type="button" className="btn" onClick={onCancel}>
          {t('Cancel')}
        </button>
        <button type="submit" className="btn btn-primary" disabled={!valid}>
          {initial ? t('Save') : t('Save & add to plate')}
        </button>
      </div>
    </form>
  )
}
