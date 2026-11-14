import { useEffect, useId, useRef, useState } from 'react'
import { getLang, t, tn } from '../../i18n'
import { todayISO } from '../../lib/dates'
import { hourToTime, nutrientsForGrams } from '../../lib/foodLog'
import { eu, fmt0, fmt1, fmtE } from '../../lib/format'
import { matchItem, resolveAmount } from '../../lib/ai/match'
import { entryForFeature, missingInput } from '../../lib/ai/models'
import { buildParsePrompt, buildSpeechPrompt } from '../../lib/ai/prompts'
import type { ParseResult } from '../../lib/ai/schemas'
import type { AiAudio, AiError as AiErrorCode } from '../../lib/ai/provider'
import { dayAfter } from '../../lib/progress'
import { findByBarcode, searchOffProducts } from '../../lib/openFoodFacts'
import type { FoodItem } from '../../lib/types'
import { runAi } from '../../platform/ai/run'
import { recorderAvailable, startRecording, type Recording } from '../../platform/recorder'
import { speechAvailable, startListening } from '../../platform/speech'
import { useOnline } from '../../store/online'
import { useDayTargets, useDayTotals } from '../../store/selectors'
import { newId, useStore } from '../../store/useStore'
import { type DescribeState, type ReviewLine, useUI } from '../../store/useUI'
import { unitText } from '../AmountField'
import { DayAfterStrip } from '../drawer/FoodDetail'
import { IconMic, IconTrash } from '../icons'
import { IconButton } from '../ui/IconButton'
import { Notice } from '../ui/Notice'
import { OptionTile } from '../ui/OptionTile'
import { AiError } from './AiError'
import { withAiConsent } from './ConsentSheet'

/** How the answer's unit is written in "from: …" (the words of the text, not the JSON value). */
const UNIT_WORD = {
  en: { g: 'g', ml: 'ml', piece: '', slice: 'slice', cup: 'cup', tbsp: 'tbsp', tsp: 'tsp', serving: 'serving' },
  de: { g: 'g', ml: 'ml', piece: '', slice: 'Scheibe', cup: 'Tasse', tbsp: 'EL', tsp: 'TL', serving: 'Portion' },
} as const

/** Online look-ups for lines not in the catalog: at most this many, one after the other (Open Food Facts rate limit). */
const MAX_ONLINE = 5

const setDescribe = (patch: Partial<DescribeState>) => {
  const cur = useUI.getState().drawerDescribe
  if (cur) useUI.getState().set({ drawerDescribe: { ...cur, ...patch } })
}

const lineNutrients = (l: ReviewLine) =>
  l.quick
    ? { calories: l.quick.calories, protein: l.quick.protein, carbs: l.quick.carbs, fat: l.quick.fat }
    : l.food?.per100g && l.amount != null && l.portion
      ? nutrientsForGrams(l.food.per100g, l.amount * l.portion.grams)
      : { calories: 0, protein: 0, carbs: 0, fat: 0 }

/** A food chosen for a line: online products are kept in the catalog first (same as the online search). */
export function chooseFood(line: ReviewLine, food: FoodItem): ReviewLine {
  let f = food
  if (food.source === 'openfoodfacts' && !useStore.getState().foods.some((x) => x.id === food.id)) {
    useStore.getState().saveFood(food, { refresh: true })
    f = (food.barcode && findByBarcode(useStore.getState().foods, food.barcode)) || food
  }
  const { amount, portion } = resolveAmount(line.item, f)
  return { ...line, status: 'found', food: f, amount, portion, quick: undefined, candidates: undefined }
}

/**
 * F1 (6.5): "Describe what you ate" → the model splits the text into foods → they are matched on the device →
 * "Check the suggestion" → onto the plate. Two pages of the logger; the text is kept on every way back.
 */
export function DescribeFlow({
  hour,
  onReplace,
  onToPlate,
  onSearch,
}: {
  hour: number
  onReplace(key: string, how: 'search' | 'scan' | 'quick'): void
  onToPlate(lines: ReviewLine[], hourHint: number | null): void
  /** The way by hand after an error: back to the search. */
  onSearch(): void
}) {
  const state = useUI((s) => s.drawerDescribe)
  if (!state) return null
  return state.page === 'describe' ? (
    <DescribePage state={state} onSearch={onSearch} />
  ) : (
    <ReviewPage state={state} hour={hour} onReplace={onReplace} onToPlate={onToPlate} />
  )
}

function DescribePage({ state, onSearch }: { state: DescribeState; onSearch(): void }) {
  const speechOn = useStore((s) => !!s.settings.ai?.speech)
  // A model assigned to "Speech" listens to a recording; without one (or after "Use browser speech recognition") the browser does.
  const modelAssigned = useStore((s) => !!entryForFeature(s.settings.ai, 'speech'))
  const byModel = modelAssigned && recorderAvailable()
  const [canSpeak, setCanSpeak] = useState(false)
  const [listening, setListening] = useState(false)
  const recording = useRef<Recording | null>(null)
  const lastAudio = useRef<AiAudio | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<AiErrorCode | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const stop = useRef<(() => void) | null>(null)
  const abort = useRef<AbortController | null>(null)
  const fieldId = useId()
  const online = useOnline()

  useEffect(() => {
    if (speechOn) void (byModel ? Promise.resolve(true) : speechAvailable()).then(setCanSpeak)
    return () => {
      stop.current?.()
      recording.current?.cancel()
      abort.current?.abort()
    }
  }, [speechOn, byModel])

  /** Speech by recording: on the device, then to the model assigned to "Speech" (consent first). */
  const record = () => {
    if (listening) return recording.current?.stop()
    setNote(null)
    setError(null)
    // The provider says the model takes no audio: nothing is recorded or sent.
    if (missingInput(useStore.getState().settings.ai, 'speech') === 'audio') return setError('no-audio')
    withAiConsent(() => {
      setListening(true)
      void startRecording({
        onDone: (audio) => {
          recording.current = null
          setListening(false)
          lastAudio.current = audio
          void create(audio)
        },
        onError: (why) => {
          recording.current = null
          setListening(false)
          setNote(why === 'denied' ? t('The microphone is not allowed. Type instead.') : t('Nothing understood. Try again or type.'))
        },
      }).then((r) => {
        recording.current = r
      })
    })
  }

  /** Unassigns the Speech model (kept until a model is chosen again under More → AI assistant). */
  const toBrowserSpeech = () => {
    const ai = useStore.getState().settings.ai
    if (ai) useStore.getState().updateSettings({ ai: { ...ai, assign: { ...ai.assign, speech: undefined } } })
    setError(null)
    void speechAvailable().then((ok) => {
      setCanSpeak(ok)
      if (!ok) setNote(t('Speech recognition is not available here. Type instead.'))
    })
  }

  const changeModel = () => {
    const ui = useUI.getState()
    ui.closeDrawer()
    ui.setView('more')
    ui.set({ morePage: 'ai' })
    // The page is not there yet: wait for it, then bring "Speech" into view.
    let tries = 0
    const focus = () => {
      const el = document.querySelector<HTMLElement>('[data-testid="ai-assign-speech"]')
      if (el) return el.focus()
      if (++tries < 20) requestAnimationFrame(focus)
    }
    requestAnimationFrame(focus)
  }

  const listen = () => {
    if (byModel) return record()
    if (listening) return stop.current?.()
    setNote(null)
    setListening(true)
    const before = state.text.trim()
    const join = (s: string) => (before ? `${before}, ${s}` : s)
    stop.current = startListening({
      lang: getLang() === 'de' ? 'de-DE' : 'en-US',
      onPartial: (s) => setDescribe({ text: join(s) }),
      onFinal: (s) => {
        setListening(false)
        setDescribe({ text: join(s) })
      },
      onError: (why) => {
        setListening(false)
        setDescribe({ text: before })
        setNote(why === 'denied' ? t('The microphone is not allowed. Type instead.') : t('Nothing understood. Try again or type.'))
      },
    })
  }

  const create = async (audio?: AiAudio) => {
    abort.current?.abort()
    const ctrl = new AbortController()
    abort.current = ctrl
    setBusy(true)
    setError(null)
    setNote(null)
    try {
      const r: { ok: true; value: ParseResult } | { ok: false; error: AiErrorCode } = audio
        ? await runAi('speech', buildSpeechPrompt(audio, getLang()), ctrl.signal)
        : await runAi('parse', buildParsePrompt(state.text, getLang()), ctrl.signal)
      if (ctrl.signal.aborted) return
      if (!r.ok) {
        if (r.error !== 'cancelled') setError(r.error)
        return
      }
      if (!r.value.items.length) return setNote(audio ? t('Nothing to log was heard.') : t('Nothing to log was found in the text.'))
      const foods = useStore.getState().foods
      const lines: ReviewLine[] = r.value.items.map((item) => {
        const m = matchItem(item, foods)
        const unit = item.unit && item.unit !== 'piece' ? UNIT_WORD[getLang() === 'de' ? 'de' : 'en'][item.unit] : ''
        const source = [item.quantity != null ? fmt1(item.quantity) : '', unit, item.name].filter(Boolean).join(' ')
        const base: ReviewLine = { key: newId(), source, name: item.name, item, status: 'missing' }
        if (m.kind === 'unique') return chooseFood(base, m.food)
        if (m.kind === 'ambiguous') return { ...base, status: 'ambiguous', candidates: m.candidates }
        return base
      })
      // Not in the catalog: one Open Food Facts search per line (at most five); the first hit is offered, not chosen.
      let looked = 0
      for (const l of lines) {
        if (l.status !== 'missing' || looked >= MAX_ONLINE || !navigator.onLine) continue
        looked++
        const res = await searchOffProducts(l.name, todayISO())
        if (ctrl.signal.aborted) return
        if (res.status === 'ok' && res.foods[0]) Object.assign(l, { status: 'ambiguous', candidates: [res.foods[0]] })
      }
      setDescribe({ page: 'review', lines, hourHint: r.value.hourHint })
    } catch {
      if (!ctrl.signal.aborted) setError('bad-response')
    } finally {
      if (abort.current === ctrl) setBusy(false)
    }
  }

  return (
    <div className="flex min-h-full flex-col">
      <h3 className="truncate px-4 pt-1 text-section font-semibold">{t('Describe what you ate')}</h3>
      <div className="space-y-3 px-4 pb-4 pt-3">
        <label className="block" htmlFor={fieldId}>
          <span className="mb-1 block text-label text-muted">{t('What did you eat?')}</span>
        </label>
        <div className="relative">
          <textarea
            id={fieldId}
            className={`field min-h-32 resize-none py-3 ${canSpeak ? '!pr-14' : ''}`}
            placeholder={t('e.g. 2 eggs, 1 slice of wholegrain bread, coffee with 50 ml milk')}
            value={state.text}
            onChange={(e) => setDescribe({ text: e.target.value })}
            disabled={busy}
            autoFocus={!state.text}
          />
          {canSpeak && (
            <button
              type="button"
              aria-pressed={listening}
              disabled={busy}
              aria-label={listening ? t('Stop') : t('Speak')}
              onClick={listen}
              className="pressable absolute right-0.5 top-0.5 grid h-11 w-11 place-items-center rounded-control"
            >
              <IconMic width={20} height={20} aria-hidden />
            </button>
          )}
        </div>
        {listening && (
          <p role="status" className="text-label">
            {byModel ? t('Recording … tap to stop') : t('Listening …')}
          </p>
        )}
        {note && (
          <Notice>
            <p role="alert">{note}</p>
          </Notice>
        )}
        {error && (
          <AiError
            error={error}
            onRetry={() => void create(lastAudio.current && !state.text.trim() ? lastAudio.current : undefined)}
            manualLabel={t('To the search')}
            onManual={onSearch}
            actions={
              error === 'no-audio'
                ? [
                    { label: t('Change model'), onClick: changeModel },
                    { label: t('Use browser speech recognition'), onClick: toBrowserSpeech },
                  ]
                : undefined
            }
          />
        )}
      </div>
      <div className="sticky bottom-0 mt-auto border-t border-line bg-surface px-4 py-3">
        {busy ? (
          <div className="flex items-center gap-3">
            <p role="status" className="flex-1 text-body">
              {t('Making a suggestion …')}
            </p>
            <button type="button" className="btn" onClick={() => abort.current?.abort()}>
              {t('Cancel')}
            </button>
          </div>
        ) : (
          <button type="button" className="btn btn-primary w-full" disabled={!state.text.trim() || !online} onClick={() => withAiConsent(() => void create())}>
            {t('Make a suggestion')}
          </button>
        )}
      </div>
    </div>
  )
}

function ReviewPage({
  state,
  hour,
  onReplace,
  onToPlate,
}: {
  state: DescribeState
  hour: number
  onReplace(key: string, how: 'search' | 'scan' | 'quick'): void
  onToPlate(lines: ReviewLine[], hourHint: number | null): void
}) {
  const date = useUI((s) => s.selectedDate)
  const targets = useDayTargets(date)
  const eaten = useDayTotals(date)
  const [hintOpen, setHintOpen] = useState(true)
  const lines = state.lines
  const update = (key: string, fn: (l: ReviewLine) => ReviewLine | null) => setDescribe({ lines: lines.flatMap((l) => (l.key === key ? (fn(l) ?? []) : [l])) })
  const found = lines.filter((l) => l.status === 'found')
  const open = lines.filter((l) => l.status === 'ambiguous').length
  const skipped = lines.filter((l) => l.status === 'missing').length
  const sum = found.reduce(
    (a, l) => {
      const n = lineNutrients(l)
      return { calories: a.calories + (n.calories ?? 0), protein: a.protein + (n.protein ?? 0), fat: a.fat + (n.fat ?? 0), carbs: a.carbs + (n.carbs ?? 0) }
    },
    { calories: 0, protein: 0, fat: 0, carbs: 0 },
  )
  const after = targets && found.length ? dayAfter(eaten, sum, targets) : null
  const showHint = hintOpen && state.hourHint != null && state.hourHint !== hour

  return (
    <div className="flex min-h-full flex-col">
      <h3 className="truncate px-4 pt-1 text-section font-semibold">{t('Check the suggestion')}</h3>
      {showHint && (
        <div className="px-4 pt-3">
          <Notice>
            <p>{t('Your text mentions {time}. Log at {time}?', { time: hourToTime(state.hourHint!) })}</p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button type="button" className="btn on-bg" onClick={() => setHintOpen(false)}>
                {t('No')}
              </button>
              <button
                type="button"
                className="btn on-bg"
                onClick={() => {
                  useUI.getState().set({ drawerHour: state.hourHint })
                  setHintOpen(false)
                }}
              >
                {t('Yes')}
              </button>
            </div>
          </Notice>
        </div>
      )}
      <ul className="divide-y divide-line px-4 pt-2" data-testid="describe-review">
        {lines.map((l) => (
          <li key={l.key} className="py-3">
            <div className="flex items-start gap-2">
              <div className="min-w-0 flex-1">
                {l.status === 'found' ? (
                  <>
                    <p className="flex items-baseline justify-between gap-2 text-body">
                      <span className="min-w-0 truncate font-medium">{l.quick ? l.quick.name || t('Quick entry') : l.food?.name}</span>
                      <span className="shrink-0 tabular-nums text-muted">
                        {fmtE(lineNutrients(l).calories ?? 0)} {eu()}
                      </span>
                    </p>
                    {!l.quick && l.amount != null && l.portion && (
                      <p className="text-label tabular-nums">
                        {fmt1(l.amount)} {unitText(l.portion.label)}
                      </p>
                    )}
                  </>
                ) : l.status === 'ambiguous' ? (
                  <p className="text-body font-medium">{t('{name} – which one?', { name: l.name })}</p>
                ) : (
                  <p className="text-body font-medium">{t('Not found: {name}', { name: l.name })}</p>
                )}
                <p className="text-label text-muted">{t('from: {text}', { text: l.source })}</p>
              </div>
              <IconButton label={t('Remove {name}', { name: l.food?.name ?? l.name })} onClick={() => update(l.key, () => null)}>
                <IconTrash width={20} height={20} />
              </IconButton>
            </div>
            {l.status === 'ambiguous' && (
              <div className="mt-2 grid gap-2" role="radiogroup" aria-label={t('{name} – which one?', { name: l.name })}>
                {l.candidates?.map((f) => (
                  <OptionTile
                    key={f.id}
                    selected={false}
                    onClick={() => update(l.key, (x) => chooseFood(x, f))}
                    title={f.name}
                    hint={f.per100g ? t('{kcal} {unit} per 100 g', { kcal: fmtE(f.per100g.calories ?? 0), unit: eu() }) : undefined}
                  />
                ))}
              </div>
            )}
            {l.status === 'missing' && (
              <div className="mt-2 grid grid-cols-3 gap-2">
                <button type="button" className="btn !px-2" onClick={() => onReplace(l.key, 'search')}>
                  {t('Search')}
                </button>
                <button type="button" className="btn !px-2" onClick={() => onReplace(l.key, 'scan')}>
                  {t('Scan')}
                </button>
                <button type="button" className="btn !px-2" onClick={() => onReplace(l.key, 'quick')}>
                  {t('Quick entry')}
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
      {found.length > 0 && (
        <div className="space-y-2 px-4 pt-3">
          <p className="text-body tabular-nums">
            {fmtE(sum.calories)} {eu()} · {fmt0(sum.protein)} {t('P')} · {fmt0(sum.fat)} {t('F')} · {fmt0(sum.carbs)} {t('C')}
          </p>
          {after && <DayAfterStrip after={after} added={sum.calories} />}
        </div>
      )}
      <div className="sticky bottom-0 mt-auto border-t border-line bg-surface px-4 py-3">
        {open > 0 ? (
          <p className="pb-2 text-label text-muted">{tn(open, 'Choose a food for {n} line first.', 'Choose a food for {n} lines first.')}</p>
        ) : skipped > 0 ? (
          <p className="pb-2 text-label text-muted">{tn(skipped, '{n} line without a food is left out.', '{n} lines without a food are left out.')}</p>
        ) : null}
        <button type="button" className="btn btn-primary w-full" disabled={open > 0 || !found.length} onClick={() => onToPlate(found, state.hourHint)}>
          {t('Add to plate ({n})', { n: found.length })}
        </button>
      </div>
    </div>
  )
}
