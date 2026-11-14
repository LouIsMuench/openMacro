import { useMemo, useRef, useState } from 'react'
import { t, type TKey } from '../../i18n'
import { buildCandidates } from '../../lib/ai/candidates'
import { planDay, type PlanSlot, type SlotId } from '../../lib/ai/dayPlan'
import { catalogFood, collectNewFoods, newFoodKey, pickAlternative, resolveNewFood, type ResolvedFood } from '../../lib/ai/newFoods'
import { buildPlanPrompt, buildSuggestPrompt } from '../../lib/ai/prompts'
import type { AiError as AiErrorCode } from '../../lib/ai/provider'
import { chipQuestion, quickChips, type QuickChip } from '../../lib/ai/quick'
import { scoreSuggestion } from '../../lib/ai/recompute'
import type { SuggestPart } from '../../lib/ai/schemas'
import { todayISO } from '../../lib/dates'
import { GRAMS, hourToTime } from '../../lib/foodLog'
import { eu, fmt0, fmtE } from '../../lib/format'
import { findByBarcode, searchOffProducts } from '../../lib/openFoodFacts'
import type { FoodItem } from '../../lib/types'
import { runAi } from '../../platform/ai/run'
import { useDayTargets, useDayTotals } from '../../store/selectors'
import { newId, useStore } from '../../store/useStore'
import { useUI } from '../../store/useUI'
import { addToPlate } from '../drawer/plateActions'
import { IconInfo } from '../icons'
import { Sheet } from '../Sheet'
import { Chip } from '../ui/Chip'
import { Notice } from '../ui/Notice'
import { OptionTile } from '../ui/OptionTile'
import { AiError } from './AiError'
import { withAiConsent } from './ConsentSheet'

/** Fewer foods than this in the catalog: no request (the suggestions come from the own catalog). */
const MIN_CANDIDATES = 5

/** One combination: a suggestion, or one meal of the day plan (`slot`, `hour`, `kcal` set). */
interface Card {
  key: string
  title: string
  reason: string
  parts: SuggestPart[]
  meal?: PlanSlot
}

type State =
  | { s: 'idle' }
  | { s: 'busy' }
  | { s: 'error'; error: AiErrorCode }
  | { s: 'few' }
  | { s: 'none' }
  | { s: 'done'; mode: 'suggest' | 'plan'; cards: Card[] }

const SLOT_LABEL: Record<SlotId, TKey> = { breakfast: 'Breakfast', lunch: 'Lunch', snack: 'Snack', dinner: 'Dinner', evening: 'Evening' }

function chipLabel(c: QuickChip): string {
  switch (c.kind) {
    case 'day':
      return t('Rest of the day')
    case 'protein':
      return t('+{g} g protein', { g: c.g })
    case 'carbs':
      return t('Fill carbs (~{g} g)', { g: c.g })
    case 'fat':
      return t('+{g} g fat', { g: c.g })
    case 'snack':
      return t('~{kcal} kcal snack', { kcal: c.kcal })
  }
}

/**
 * F3 (6.6) "What fits?": combinations that fit today's rest — or, from about 400 kcal left, a plan of the meals
 * still ahead. Foods come from the own catalog; a few may be new (own catalog → Open Food Facts → estimate, the
 * estimate always marked). Every number on the cards is computed by the app (lib/ai/recompute); the model only
 * picks foods and grams and writes one sentence.
 */
export function WhatFitsSheet() {
  const open = useUI((s) => s.sheet === 'whatfits')
  const today = todayISO()
  const targets = useDayTargets(today)
  const eaten = useDayTotals(today)
  const foods = useStore((s) => s.foods)
  const [pick, setPick] = useState<QuickChip['kind'] | null>(null)
  const [custom, setCustom] = useState<string | null>(null)
  const [state, setState] = useState<State>({ s: 'idle' })
  const [news, setNews] = useState<Record<string, ResolvedFood>>({})
  const [shown, setShown] = useState<string[]>([])
  const [added, setAdded] = useState<string[]>([])
  const [matches, setMatches] = useState<string | null>(null)
  const abort = useRef<AbortController | null>(null)
  const close = () => {
    abort.current?.abort()
    useUI.getState().set({ sheet: null })
  }

  const rest = targets
    ? { kcal: targets.kcal - eaten.calories, protein: targets.proteinG - eaten.protein, fat: targets.fatG - eaten.fat, carbs: targets.carbsG - eaten.carbs }
    : null
  const chips = rest && targets ? quickChips(rest, targets) : []
  // Own words win while the field has text; an empty field falls back to the chosen chip.
  const chip = custom?.trim() ? null : (chips.find((c) => c.kind === pick) ?? chips[0] ?? null)
  const mode: 'suggest' | 'plan' = chip?.kind === 'day' ? 'plan' : 'suggest'
  const question = chip ? chipQuestion(chip) : custom?.trim() || 'What fits the rest of the day?'
  const resolved = useMemo(() => new Map(Object.entries(news).map(([k, v]) => [k, v.food])), [news])

  const ask = async (avoid: string[]) => {
    if (!rest || !targets) return
    const { meals, foodLogs } = useStore.getState()
    const candidates = buildCandidates(foods, meals, foodLogs, today)
    if (candidates.length < MIN_CANDIDATES) return setState({ s: 'few' })
    abort.current?.abort()
    const ctrl = new AbortController()
    abort.current = ctrl
    setState({ s: 'busy' })
    try {
      const candidateIds = new Set(candidates.map((c) => c.id))
      let cards: Card[]
      if (mode === 'plan') {
        const plan = planDay(rest, new Date().getHours())
        const r = await runAi('plan', buildPlanPrompt(question, plan.meals, candidates, avoid), ctrl.signal, {
          candidateIds,
          slotIds: plan.meals.map((m) => m.slot),
        })
        if (ctrl.signal.aborted) return
        if (!r.ok) return setState(r.error === 'cancelled' ? { s: 'idle' } : { s: 'error', error: r.error })
        cards = r.value.meals.map((m) => ({ key: m.slot, title: m.title, reason: m.reason, parts: m.parts, meal: plan.meals.find((x) => x.slot === m.slot) }))
      } else {
        const r = await runAi('suggest', buildSuggestPrompt(question, rest, candidates, avoid), ctrl.signal, { candidateIds })
        if (ctrl.signal.aborted) return
        if (!r.ok) return setState(r.error === 'cancelled' ? { s: 'idle' } : { s: 'error', error: r.error })
        cards = r.value.suggestions.map((sg, i) => ({ key: `${i}:${sg.title}`, title: sg.title, reason: sg.reason, parts: sg.parts }))
      }

      // New foods: own catalog → Open Food Facts (best hit, the next ones selectable) → the model's estimate.
      const found: Record<string, ResolvedFood> = {}
      for (const ref of collectNewFoods(cards.flatMap((c) => c.parts))) {
        let hits: FoodItem[] | null = null
        if (!catalogFood(ref.name, foods) && navigator.onLine) {
          const res = await searchOffProducts(ref.name, today, { pageSize: 8, attempts: 1 })
          if (ctrl.signal.aborted) return
          hits = res.status === 'ok' ? res.foods : null
        }
        const one = resolveNewFood(ref, foods, hits, today, newId)
        if (one) found[ref.key] = one
      }
      const map = new Map(Object.entries(found).map(([k, v]) => [k, v.food]))
      cards = cards.filter((c) => scoreSuggestion(c.parts, foods, eaten, targets, map).parts.length > 0)
      setNews(found)
      setMatches(null)
      setShown([...avoid, ...cards.map((x) => x.title)])
      setAdded([])
      setState(cards.length ? { s: 'done', mode, cards } : { s: 'none' })
    } catch {
      if (!ctrl.signal.aborted) setState({ s: 'error', error: 'bad-response' })
    }
  }

  /** The confirmation of new foods: the ones from Open Food Facts or an estimate are saved to the catalog now. */
  const toPlate = (card: Card) => {
    if (!targets) return
    const scored = scoreSuggestion(card.parts, foods, eaten, targets, resolved)
    for (const p of scored.parts) {
      let food = p.food
      if (!useStore.getState().foods.some((f) => f.id === food.id)) {
        useStore.getState().saveFood(food, food.source === 'openfoodfacts' ? { refresh: true } : undefined)
        food = (food.barcode && findByBarcode(useStore.getState().foods, food.barcode)) || food
      }
      addToPlate(food, { amount: p.grams, portion: GRAMS })
    }
    setAdded((a) => [...a, card.key])
    const hour = card.meal?.hour
    const ui = useUI.getState()
    ui.set({ sheet: null })
    if (ui.drawerHour == null) useUI.getState().logFood('search', hour)
    useUI.getState().set({ drawerPlateOpen: true, drawerDescribe: null, ...(hour != null ? { drawerHour: hour, selectedDate: today } : {}) })
  }

  const busy = state.s === 'busy'
  const anyEstimate = state.s === 'done' && state.cards.some((c) => c.parts.some((p) => !p.id && news[newFoodKey(p.name ?? '')]?.source === 'estimate'))
  return (
    <Sheet
      open={open}
      onClose={close}
      title={t('What fits?')}
      footer={
        <div className="px-4 py-3">
          {busy ? (
            <div className="flex items-center gap-3">
              <p role="status" className="flex-1 text-body">
                {t('Looking for combinations …')}
              </p>
              <button type="button" className="btn" onClick={() => abort.current?.abort()}>
                {t('Cancel')}
              </button>
            </div>
          ) : (
            <button type="button" className="btn btn-primary w-full" disabled={!question.trim() || !rest} onClick={() => withAiConsent(() => void ask([]))}>
              {t('Show suggestions')}
            </button>
          )}
        </div>
      }
    >
      <div className="space-y-4 px-4 pb-4 pt-1">
        {rest && (
          <p className="text-body tabular-nums" data-testid="whatfits-rest">
            {rest.kcal < 0
              ? t('{n} kcal over target', { n: fmtE(-rest.kcal) })
              : t('Left today: {kcal} {unit} · P {p} · F {f} · C {c}', {
                  kcal: fmtE(rest.kcal),
                  unit: eu(),
                  p: fmt0(Math.max(0, rest.protein)),
                  f: fmt0(Math.max(0, rest.fat)),
                  c: fmt0(Math.max(0, rest.carbs)),
                })}
          </p>
        )}
        {chips.length > 0 && (
          <div className="flex flex-wrap gap-2" role="group" aria-label={t('Quick questions')}>
            {chips.map((c) => (
              <Chip
                key={c.kind}
                kind="value"
                selected={chip?.kind === c.kind}
                onClick={() => {
                  setPick(c.kind)
                  setCustom(null)
                }}
              >
                {chipLabel(c)}
              </Chip>
            ))}
          </div>
        )}
        <label className="block">
          <span className="mb-1 block text-label text-muted">{t('Or ask in your own words')}</span>
          <input
            className="field"
            value={custom ?? ''}
            placeholder={chip ? chipLabel(chip) : undefined}
            onChange={(e) => setCustom(e.target.value)}
            disabled={busy}
          />
        </label>

        {state.s === 'few' && (
          <Notice>
            <p role="alert">{t('Log a few more foods first – suggestions come from your own catalog.')}</p>
          </Notice>
        )}
        {state.s === 'none' && (
          <Notice>
            <p role="alert">{t('No fitting combination found.')}</p>
            <button type="button" className="btn on-bg mt-3 w-full" onClick={() => void ask(shown)}>
              {t('Try again')}
            </button>
          </Notice>
        )}
        {state.s === 'error' && (
          <AiError
            error={state.error}
            onRetry={() => void ask([])}
            manualLabel={t('To the search')}
            onManual={() => {
              close()
              if (useUI.getState().drawerHour == null) useUI.getState().logFood('search')
            }}
          />
        )}
        {state.s === 'done' && targets && (
          <>
            {state.mode === 'plan' && <PlanTotal cards={state.cards} foods={foods} eaten={eaten} targets={targets} resolved={resolved} />}
            <ul className="space-y-3" data-testid="whatfits-list">
              {state.cards.map((card) => {
                const r = scoreSuggestion(card.parts, foods, eaten, targets, resolved)
                const a = r.after
                return (
                  <li key={card.key} className="rounded-control bg-surface-2 p-3" data-testid={card.meal ? `whatfits-meal-${card.meal.slot}` : undefined}>
                    {card.meal && (
                      <p className="text-label tabular-nums text-muted">
                        {t('{time} · {meal}', { time: hourToTime(card.meal.hour), meal: t(SLOT_LABEL[card.meal.slot]) })} ·{' '}
                        {t('about {kcal} {unit}', { kcal: fmtE(card.meal.kcal), unit: eu() })}
                      </p>
                    )}
                    <h3 className="text-body font-semibold">{card.title}</h3>
                    <ul className="mt-1 space-y-1 text-label">
                      {r.parts.map((p) => {
                        const res = p.newKey ? news[p.newKey] : undefined
                        return (
                          <li key={p.food.id} className="tabular-nums">
                            {p.food.name} · {fmt0(p.grams)} g
                            {res?.source === 'off' && (
                              <span className="block text-muted">
                                {t('Open Food Facts')} · {t('{kcal} {unit} per 100 g', { kcal: fmtE(p.food.per100g?.calories ?? 0), unit: eu() })}
                                {res.alternatives.length > 0 && (
                                  <>
                                    {' · '}
                                    <button
                                      type="button"
                                      className="btn-text !min-h-0 !p-0 underline"
                                      onClick={() => setMatches(matches === p.newKey ? null : (p.newKey ?? null))}
                                    >
                                      {t('Other matches')}
                                    </button>
                                  </>
                                )}
                              </span>
                            )}
                            {res?.source === 'estimate' && (
                              <span className="flex items-start gap-1.5 text-muted">
                                <IconInfo width={14} height={14} className="mt-0.5 shrink-0" aria-hidden />
                                <span>
                                  {t('Estimated – check this value')} ·{' '}
                                  {t('{kcal} {unit} per 100 g', { kcal: fmtE(p.food.per100g?.calories ?? 0), unit: eu() })}
                                </span>
                              </span>
                            )}
                            {res?.source === 'off' && matches === p.newKey && (
                              <span className="mt-1 grid gap-2" role="radiogroup" aria-label={t('Other matches')}>
                                {[res.food, ...res.alternatives].map((f) => (
                                  <OptionTile
                                    key={f.id}
                                    selected={f.id === res.food.id}
                                    onClick={() => setNews((n) => ({ ...n, [p.newKey!]: pickAlternative(res, f) }))}
                                    title={f.name}
                                    hint={t('{kcal} {unit} per 100 g', { kcal: fmtE(f.per100g?.calories ?? 0), unit: eu() })}
                                  />
                                ))}
                              </span>
                            )}
                          </li>
                        )
                      })}
                    </ul>
                    <p className="mt-2 text-body tabular-nums" data-testid="whatfits-sum">
                      {fmtE(r.sum.calories)} {eu()} · {fmt0(r.sum.protein)} {t('P')} · {fmt0(r.sum.fat)} {t('F')} · {fmt0(r.sum.carbs)} {t('C')}
                    </p>
                    {!card.meal && (
                      <p className="text-label tabular-nums">
                        {t('afterwards: {kcal} / {target} {unit} · P {p}/{pt} · F {f}/{ft} · C {c}/{ct}', {
                          kcal: fmtE(a.calories.after),
                          target: fmtE(a.calories.target),
                          unit: eu(),
                          p: fmt0(a.protein.after),
                          pt: fmt0(a.protein.target),
                          f: fmt0(a.fat.after),
                          ft: fmt0(a.fat.target),
                          c: fmt0(a.carbs.after),
                          ct: fmt0(a.carbs.target),
                        })}
                      </p>
                    )}
                    {card.reason && <p className="mt-1 text-label text-muted">{card.reason}</p>}
                    <button type="button" className="btn on-bg mt-3 w-full" onClick={() => toPlate(card)}>
                      {card.meal ? t('Add to plate · {time}', { time: hourToTime(card.meal.hour) }) : t('Add to Plate')}
                    </button>
                    {added.includes(card.key) && (
                      <p role="status" className="mt-1 text-label text-muted">
                        {t('Added to the plate')}
                      </p>
                    )}
                  </li>
                )
              })}
            </ul>
            {anyEstimate && (
              <Notice>
                <p>{t('Estimated foods are saved to your catalog when you add them.')}</p>
              </Notice>
            )}
            <button type="button" className="btn-text -ml-3" onClick={() => void ask(shown)}>
              {t('Other suggestions')}
            </button>
          </>
        )}
      </div>
    </Sheet>
  )
}

/** The whole plan at a glance: the sum of all meals and the day afterwards (computed by the app). */
function PlanTotal({
  cards,
  foods,
  eaten,
  targets,
  resolved,
}: {
  cards: Card[]
  foods: FoodItem[]
  eaten: { calories: number; protein: number; fat: number; carbs: number }
  targets: { kcal: number; proteinG: number; fatG: number; carbsG: number }
  resolved: ReadonlyMap<string, FoodItem>
}) {
  const r = scoreSuggestion(
    cards.flatMap((c) => c.parts),
    foods,
    eaten,
    targets,
    resolved,
  )
  return (
    <p className="text-body tabular-nums" data-testid="whatfits-plan-total">
      {t('Plan: {kcal} {unit} · {p} {pl} · {f} {fl} · {c} {cl}', {
        kcal: fmtE(r.sum.calories),
        unit: eu(),
        p: fmt0(r.sum.protein),
        pl: t('P'),
        f: fmt0(r.sum.fat),
        fl: t('F'),
        c: fmt0(r.sum.carbs),
        cl: t('C'),
      })}
    </p>
  )
}
