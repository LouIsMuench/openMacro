import { useEffect, useId, useRef, useState } from 'react'
import { todayISO } from '../../lib/dates'
import { caloriesFromInput, defaultServingFor, editorPortions, kcalFromMacros } from '../../lib/foodLog'
import { parseNum, roundE } from '../../lib/format'
import type { FoodItem } from '../../lib/types'
import { newId } from '../../store/useStore'
import type { FoodPrefill } from '../../store/useUI'
import { IconCamera, IconChevron, IconPlus, IconTrash } from '../icons'
import { FieldFlag, NutrientFields, type NutrientValues } from './NutrientFields'
import { Notice } from '../ui/Notice'
import { FieldLabel } from '../ui/FieldLabel'
import { IconButton } from '../ui/IconButton'
import { Switch } from '../ui/Switch'
import { t } from '../../i18n'
import { NumInput } from '../Numpad'

/**
 * Own food, as a page of the logger ([R-01]–[R-03]): name, nutrition per 100 g (energy, protein, fat, carbs), then —
 * folded unless needed — brand, barcode, own units and "liquid". Reports unsaved changes so leaving can ask first.
 */
export function CustomFoodEditor({
  barcode = '',
  name: initialName = '',
  initial,
  prefill,
  onSave,
  onCancel,
  onDirty,
  onPhoto,
}: {
  barcode?: string
  /** Name to start with (the search text of "Create … as a food"). */
  name?: string
  initial?: FoodItem
  /** Values a new food starts with (a journal entry, a label photo); counted as unsaved until saved. */
  prefill?: FoodPrefill
  onSave(f: FoodItem): void
  onCancel(): void
  onDirty?(dirty: boolean): void
  /** "Photograph the nutrition table" (only for a new food, only while AI is available). */
  onPhoto?(): void
}) {
  const fid = useId()
  const flags = prefill?.flags ?? {}
  const s = (v: number | null | undefined) => (v == null ? '' : String(v))
  const ml = initial?.portions?.find((u) => u.label === 'ml')
  const per100 = initial?.per100g ?? prefill?.per100g
  const startPortions = initial?.portions ?? prefill?.portions
  const [name, setName] = useState(initial?.name ?? prefill?.name ?? initialName)
  const [brand, setBrand] = useState(initial?.brand ?? prefill?.brand ?? '')
  const [code, setCode] = useState(initial?.barcode ?? prefill?.barcode ?? barcode)
  // Energy is typed in the chosen unit (kcal / kJ) and stored in kcal.
  const [nut, setNut] = useState<NutrientValues>({
    kcal: s(per100?.calories == null ? null : roundE(per100.calories)),
    protein: s(per100?.protein),
    fat: s(per100?.fat),
    carbs: s(per100?.carbs),
  })
  const { kcal, protein: p, carbs: c, fat: f } = nut
  const [units, setUnits] = useState<{ label: string; grams: string }[]>(
    startPortions
      ? startPortions.filter((u) => u.label !== 'ml').map((u) => ({ label: u.label, grams: String(u.grams) }))
      : [{ label: 'serving', grams: '100' }],
  )
  const [liquid, setLiquid] = useState(!!ml || !!prefill?.liquid)
  const [density, setDensity] = useState(ml ? String(ml.grams) : '1')
  const [more, setMore] = useState(
    !!(
      barcode ||
      initial?.brand ||
      initial?.barcode ||
      ml ||
      prefill?.brand ||
      prefill?.barcode ||
      prefill?.liquid ||
      prefill?.flags?.brand ||
      prefill?.flags?.units
    ),
  )

  // Unsaved changes: anything differs from how the page opened. Prefilled values count as unsaved (nothing is
  // dropped silently when leaving).
  const snapshot = JSON.stringify([name, brand, code, kcal, p, c, f, units, liquid, density])
  const start = useRef(prefill ? '' : snapshot)
  const dirty = snapshot !== start.current
  useEffect(() => onDirty?.(dirty), [dirty, onDirty])

  const macrosKcal = kcalFromMacros(parseNum(p) ?? 0, parseNum(c) ?? 0, parseNum(f) ?? 0)
  const calories = caloriesFromInput(parseNum(kcal), parseNum(p) ?? 0, parseNum(c) ?? 0, parseNum(f) ?? 0)
  const portions = editorPortions(units, liquid, density)
  const valid = name.trim().length > 0 && calories >= 0

  return (
    <form
      className="flex min-h-full flex-col"
      onSubmit={(e) => {
        e.preventDefault()
        if (!valid) return
        onSave({
          ...(initial ?? {}),
          id: initial?.id ?? newId(),
          name: name.trim(),
          brand: brand.trim() || undefined,
          barcode: code.replace(/\D/g, '') || undefined,
          source: 'custom',
          logCount: initial?.logCount ?? 0,
          lastLogged: initial?.lastLogged ?? todayISO(),
          ...(!initial && prefill?.micros100g ? { micros100g: prefill.micros100g } : {}),
          per100g: { ...(initial?.per100g ?? prefill?.per100g ?? {}), calories, protein: parseNum(p) ?? 0, carbs: parseNum(c) ?? 0, fat: parseNum(f) ?? 0 },
          portions,
          // Default: one of the first unit (e.g. "1 serving"), otherwise 100 g.
          defaultServing: defaultServingFor(portions),
        })
      }}
    >
      <div className="space-y-5 px-4 pb-4 pt-1">
        <h3 className="text-section font-semibold">{initial ? t('Edit food') : t('New food')}</h3>
        {onPhoto && !initial && (
          <button type="button" className="btn w-full" onClick={onPhoto}>
            <IconCamera width={20} height={20} aria-hidden />
            {t('Photograph the nutrition table')}
          </button>
        )}
        {prefill?.fromPhoto && (
          <Notice>
            <p>{t('Read from your photo. Compare with the label before saving.')}</p>
            {prefill.hints?.map((h) => (
              <p key={h} className="mt-1">
                {h}
              </p>
            ))}
          </Notice>
        )}
        <div>
          <label className="block">
            <FieldLabel text={t('Name')} required />
            <input
              className="field"
              placeholder={t('e.g. Greek yoghurt')}
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoFocus={!initialName && !prefill?.name}
              aria-describedby={flags.name ? `${fid}-name` : undefined}
            />
          </label>
          <FieldFlag id={`${fid}-name`} text={flags.name} />
        </div>

        <section className="space-y-2">
          <h4 className="text-body font-semibold">{t('Nutrition per 100 g')}</h4>
          <NutrientFields values={nut} onChange={setNut} kcalPlaceholder={String(roundE(macrosKcal))} flags={flags} flagId={fid} />
        </section>

        <section>
          <button
            type="button"
            className="flex min-h-11 w-full items-center justify-between text-body font-semibold"
            aria-expanded={more}
            onClick={() => setMore((m) => !m)}
          >
            {t('Brand, barcode and units')}
            <IconChevron width={20} height={20} className={`text-muted ${more ? '-rotate-90' : 'rotate-90'}`} aria-hidden />
          </button>
          {more && (
            <div className="space-y-4 pt-2">
              <label className="block">
                <FieldLabel text={t('Brand (optional)')} />
                <input className="field" value={brand} onChange={(e) => setBrand(e.target.value)} aria-describedby={flags.brand ? `${fid}-brand` : undefined} />
              </label>
              <FieldFlag id={`${fid}-brand`} text={flags.brand} />
              <label className="block">
                <FieldLabel text={t('Barcode (optional)')} />
                <input className="field" placeholder={t('Barcode (optional)')} inputMode="numeric" value={code} onChange={(e) => setCode(e.target.value)} />
              </label>
              <div className="space-y-2">
                <p className="text-label text-muted">{t('Units (weight of one unit) – grams are always available')}</p>
                <FieldFlag id={`${fid}-units`} text={flags.units} />
                {units.map((u, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <input
                      className="field"
                      placeholder={t('e.g. slice')}
                      value={u.label}
                      aria-label={t('Unit')}
                      onChange={(e) => setUnits(units.map((x, k) => (k === i ? { ...x, label: e.target.value } : x)))}
                    />
                    <span className="text-label text-muted">=</span>
                    <NumInput
                      className="field !w-20 text-right tabular-nums"
                      value={u.grams}
                      aria-label={t('Grams per {name}', { name: u.label || t('unit') })}
                      onChange={(v) => setUnits(units.map((x, k) => (k === i ? { ...x, grams: v } : x)))}
                    />
                    <span className="text-label text-muted">g</span>
                    <IconButton label={t('Remove unit')} onClick={() => setUnits(units.filter((_, k) => k !== i))}>
                      <IconTrash width={20} height={20} />
                    </IconButton>
                  </div>
                ))}
                <button type="button" className="btn-text -ml-3" onClick={() => setUnits([...units, { label: '', grams: '' }])}>
                  <IconPlus width={16} height={16} aria-hidden />
                  {t('Add unit')}
                </button>
                <div className="flex min-h-11 items-center gap-3 text-body">
                  <span className="flex-1">{t('Liquid – log in ml')}</span>
                  {liquid && (
                    <span className="flex items-center gap-1 text-label text-muted">
                      1 ml =
                      <NumInput className="field !w-16 text-right" value={density} onChange={(v) => setDensity(v)} aria-label={t('Grams per ml')} />g
                    </span>
                  )}
                  <Switch checked={liquid} onChange={setLiquid} label={t('Liquid – log in ml')} />
                </div>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Fixed footer: cancel and save. */}
      <div className="sticky bottom-0 mt-auto grid grid-cols-[2fr_3fr] gap-2 border-t border-line bg-surface px-4 py-3">
        <button type="button" className="btn" onClick={onCancel}>
          {t('Cancel')}
        </button>
        <button type="submit" className="btn btn-primary" disabled={!valid}>
          {t('Save')}
        </button>
      </div>
    </form>
  )
}
