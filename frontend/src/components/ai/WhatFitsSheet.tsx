import { useRef, useState } from 'react'
import { t, type TKey } from '../../i18n'
import { buildCandidates } from '../../lib/ai/candidates'
import { buildSuggestPrompt } from '../../lib/ai/prompts'
import type { AiError as AiErrorCode } from '../../lib/ai/provider'
import { scoreSuggestion } from '../../lib/ai/recompute'
import type { Suggestion } from '../../lib/ai/schemas'
import { todayISO } from '../../lib/dates'
import { GRAMS } from '../../lib/foodLog'
import { eu, fmt0, fmtE } from '../../lib/format'
import { runAi } from '../../platform/ai/run'
import { useDayTargets, useDayTotals } from '../../store/selectors'
import { useStore } from '../../store/useStore'
import { useUI } from '../../store/useUI'
import { addToPlate } from '../drawer/plateActions'
import { Sheet } from '../Sheet'
import { Chip } from '../ui/Chip'
import { Notice } from '../ui/Notice'
import { AiError } from './AiError'
import { withAiConsent } from './ConsentSheet'

/** Fewer foods than this in the catalog: no request (the suggestions come from the own catalog). */
const MIN_CANDIDATES = 5
const QUICK: TKey[] = ['Rest of the day', '+30 g protein', '+20 g fat, few carbs', 'About 400 kcal']

type State = { s: 'idle' } | { s: 'busy' } | { s: 'error'; error: AiErrorCode } | { s: 'few' } | { s: 'none' } | { s: 'done'; list: Suggestion[] }

/**
 * F3 (6.6) "What fits?": up to three combinations from the own catalog that fit today's rest. Every number on the
 * cards is computed by the app (lib/ai/recompute); the model only picks foods and grams and writes one sentence.
 */
export function WhatFitsSheet() {
  const open = useUI((s) => s.sheet === 'whatfits')
  const today = todayISO()
  const targets = useDayTargets(today)
  const eaten = useDayTotals(today)
  const foods = useStore((s) => s.foods)
  const [question, setQuestion] = useState(t('Rest of the day'))
  const [state, setState] = useState<State>({ s: 'idle' })
  const [shown, setShown] = useState<string[]>([])
  const abort = useRef<AbortController | null>(null)
  const close = () => {
    abort.current?.abort()
    useUI.getState().set({ sheet: null })
  }

  const rest = targets
    ? { kcal: targets.kcal - eaten.calories, protein: targets.proteinG - eaten.protein, fat: targets.fatG - eaten.fat, carbs: targets.carbsG - eaten.carbs }
    : null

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
      const r = await runAi('suggest', buildSuggestPrompt(question, rest, candidates, avoid), ctrl.signal, {
        candidateIds: new Set(candidates.map((c) => c.id)),
      })
      if (ctrl.signal.aborted) return
      if (!r.ok) return setState(r.error === 'cancelled' ? { s: 'idle' } : { s: 'error', error: r.error })
      const list = r.value.suggestions.filter((sg) => scoreSuggestion(sg.parts, foods, eaten, targets).parts.length > 0)
      setShown([...avoid, ...list.map((x) => x.title)])
      setState(list.length ? { s: 'done', list } : { s: 'none' })
    } catch {
      if (!ctrl.signal.aborted) setState({ s: 'error', error: 'bad-response' })
    }
  }

  const toPlate = (sg: Suggestion) => {
    if (!targets) return
    const scored = scoreSuggestion(sg.parts, foods, eaten, targets)
    for (const p of scored.parts) addToPlate(p.food, { amount: p.grams, portion: GRAMS })
    const ui = useUI.getState()
    ui.set({ sheet: null })
    if (ui.drawerHour == null) useUI.getState().logFood('search')
    useUI.getState().set({ drawerPlateOpen: true, drawerDescribe: null })
  }

  const busy = state.s === 'busy'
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
        <div className="flex flex-wrap gap-2" role="group" aria-label={t('Quick questions')}>
          {QUICK.map((k) => (
            <Chip key={k} kind="value" selected={question === t(k)} onClick={() => setQuestion(t(k))}>
              {t(k)}
            </Chip>
          ))}
        </div>
        <label className="block">
          <span className="mb-1 block text-label text-muted">{t('Or ask in your own words')}</span>
          <input className="field" value={question} onChange={(e) => setQuestion(e.target.value)} disabled={busy} />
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
            <ul className="space-y-3" data-testid="whatfits-list">
              {state.list.map((sg) => {
                const r = scoreSuggestion(sg.parts, foods, eaten, targets)
                const a = r.after
                return (
                  <li key={sg.title + sg.parts.map((p) => p.id).join()} className="rounded-control bg-surface-2 p-3">
                    <h3 className="text-body font-semibold">{sg.title}</h3>
                    <ul className="mt-1 text-label">
                      {r.parts.map((p) => (
                        <li key={p.food.id} className="tabular-nums">
                          {p.food.name} · {fmt0(p.grams)} g
                        </li>
                      ))}
                    </ul>
                    <p className="mt-2 text-body tabular-nums" data-testid="whatfits-sum">
                      {fmtE(r.sum.calories)} {eu()} · {fmt0(r.sum.protein)} {t('P')} · {fmt0(r.sum.fat)} {t('F')} · {fmt0(r.sum.carbs)} {t('C')}
                    </p>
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
                    {sg.reason && <p className="mt-1 text-label text-muted">{sg.reason}</p>}
                    <button type="button" className="btn on-bg mt-3 w-full" onClick={() => toPlate(sg)}>
                      {t('Add to Plate')}
                    </button>
                  </li>
                )
              })}
            </ul>
            <button type="button" className="btn-text -ml-3" onClick={() => void ask(shown)}>
              {t('Other suggestions')}
            </button>
          </>
        )}
      </div>
    </Sheet>
  )
}
