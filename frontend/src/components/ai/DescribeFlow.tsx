import { type CSSProperties, type RefObject, useEffect, useId, useRef, useState } from 'react'
import { getLang, locale, t, tn } from '../../i18n'
import { todayISO } from '../../lib/dates'
import { hourToTime, nutrientsForGrams, sumNutrients, unitText } from '../../lib/foodLog'
import { eu, fmt1, fmtE } from '../../lib/format'
import { MAX_RECORD_MS } from '../../lib/ai/audio'
import { matchItem, resolveAmount } from '../../lib/ai/match'
import { entryForFeature, missingInput } from '../../lib/ai/models'
import { buildParsePrompt, buildSpeechPrompt } from '../../lib/ai/prompts'
import type { ParseResult } from '../../lib/ai/schemas'
import type { AiAudio, AiError as AiErrorCode } from '../../lib/ai/provider'
import { dayAfter } from '../../lib/progress'
import { searchOffProducts } from '../../lib/openFoodFacts'
import type { FoodItem } from '../../lib/types'
import { runAi } from '../../platform/ai/run'
import { recorderAvailable, startRecording, type Recording } from '../../platform/recorder'
import { speechAvailable, startListening } from '../../platform/speech'
import { useOnline } from '../../store/online'
import { useDayTargets, useDayTotals } from '../../store/selectors'
import { newId, useStore } from '../../store/useStore'
import { type DescribeState, type ReviewLine, useUI } from '../../store/useUI'
import { DayAfterStrip } from '../drawer/FoodDetail'
import { cacheOnlineFood } from '../drawer/onlineFood'
import { IconMic, IconStop, IconTrash } from '../icons'
import { IconButton } from '../ui/IconButton'
import { MacroLine } from '../ui/MacroLine'
import { Notice } from '../ui/Notice'
import { OptionTile } from '../ui/OptionTile'
import { AiError } from './AiError'
import { AiFooter } from './AiFooter'
import { withAiConsent } from './ConsentSheet'
import { useAiRequest } from './useAiRequest'

/** How the answer's unit is written in "from: …" (the words of the text, not the JSON value). */
const UNIT_WORD = {
  en: { g: 'g', ml: 'ml', piece: '', slice: 'slice', cup: 'cup', tbsp: 'tbsp', tsp: 'tsp', serving: 'serving' },
  de: { g: 'g', ml: 'ml', piece: '', slice: 'Scheibe', cup: 'Tasse', tbsp: 'EL', tsp: 'TL', serving: 'Portion' },
} as const

/** Online look-ups for lines not in the catalog: at most this many, at most `ONLINE_AT_ONCE` at a time (Open Food Facts rate limit). */
const MAX_ONLINE = 5
const ONLINE_AT_ONCE = 2

/** Why the microphone gave nothing. */
const micNote = (why: string) => (why === 'denied' ? t('The microphone is not allowed. Type instead.') : t('Nothing understood. Try again or type.'))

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
  if (food.source === 'openfoodfacts' && !useStore.getState().foods.some((x) => x.id === food.id)) f = cacheOnlineFood(food)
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
  const [startedAt, setStartedAt] = useState(0)
  const recording = useRef<Recording | null>(null)
  /** Stop or discard pressed before the microphone was ready: carried out as soon as it is. */
  const early = useRef<'stop' | 'cancel' | null>(null)
  const meter = useRef<HTMLDivElement>(null)
  const lastAudio = useRef<AiAudio | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<AiErrorCode | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const stop = useRef<(() => void) | null>(null)
  const request = useAiRequest()
  const fieldId = useId()
  const online = useOnline()

  useEffect(() => {
    if (speechOn) void (byModel ? Promise.resolve(true) : speechAvailable()).then(setCanSpeak)
    return () => {
      stop.current?.()
      recording.current?.cancel()
    }
  }, [speechOn, byModel])

  /** Speech by recording: on the device, then to the model assigned to "Speech" (consent first). */
  const record = () => {
    if (listening) {
      if (recording.current) recording.current.stop()
      else early.current = 'stop'
      return
    }
    setNote(null)
    setError(null)
    // The provider says the model takes no audio: nothing is recorded or sent.
    if (missingInput(useStore.getState().settings.ai, 'speech') === 'audio') return setError('no-audio')
    withAiConsent(() => {
      early.current = null
      setStartedAt(Date.now())
      setListening(true)
      void startRecording({
        onLevel: (level) => meter.current?.style.setProperty('--level', level.toFixed(3)),
        onDone: (audio) => {
          recording.current = null
          setListening(false)
          lastAudio.current = audio
          void create(audio)
        },
        onError: (why) => {
          recording.current = null
          setListening(false)
          setNote(micNote(why))
        },
      }).then((r) => {
        recording.current = r
        if (early.current === 'stop') r?.stop()
        if (early.current === 'cancel') {
          r?.cancel()
          recording.current = null
        }
        early.current = null
      })
    })
  }

  /** Drops the recording: nothing is sent. */
  const discard = () => {
    if (recording.current) recording.current.cancel()
    else early.current = 'cancel'
    recording.current = null
    setListening(false)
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
    setStartedAt(Date.now())
    setListening(true)
    const before = state.text.trim()
    const join = (s: string) => (before ? `${before}, ${s}` : s)
    stop.current = startListening({
      lang: locale(),
      onPartial: (s) => setDescribe({ text: join(s) }),
      onFinal: (s) => {
        setListening(false)
        setDescribe({ text: join(s) })
      },
      onError: (why) => {
        setListening(false)
        setDescribe({ text: before })
        setNote(micNote(why))
      },
    })
  }

  const create = async (audio?: AiAudio) => {
    setBusy(true)
    setError(null)
    setNote(null)
    await request.run(
      async (signal) => {
        const r: { ok: true; value: ParseResult } | { ok: false; error: AiErrorCode } = audio
          ? await runAi('speech', buildSpeechPrompt(audio, getLang()), signal)
          : await runAi('parse', buildParsePrompt(state.text, getLang()), signal)
        if (signal.aborted) return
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
        // Not in the catalog: one Open Food Facts search per line (at most five, two at a time, one attempt, a few
        // results); the first hit is offered, not chosen. Each search fills its own line, so the order stays.
        const missing = navigator.onLine ? lines.filter((l) => l.status === 'missing').slice(0, MAX_ONLINE) : []
        let next = 0
        const lookUp = async () => {
          while (next < missing.length && !signal.aborted) {
            const l = missing[next++]
            const res = await searchOffProducts(l.name, todayISO(), { pageSize: 5, attempts: 1 })
            if (res.status === 'ok' && res.foods[0]) Object.assign(l, { status: 'ambiguous', candidates: [res.foods[0]] })
          }
        }
        await Promise.all(Array.from({ length: ONLINE_AT_ONCE }, lookUp))
        if (signal.aborted) return
        setDescribe({ page: 'review', lines, hourHint: r.value.hourHint })
      },
      setError,
      () => setBusy(false),
    )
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
            className="field min-h-32 resize-none py-3"
            placeholder={t('e.g. 2 eggs, 1 slice of wholegrain bread, coffee with 50 ml milk')}
            value={state.text}
            onChange={(e) => setDescribe({ text: e.target.value })}
            disabled={busy}
            autoFocus={!state.text}
          />
        </div>
        {canSpeak && !listening && (
          <button type="button" className="btn w-full" disabled={busy} onClick={listen}>
            <IconMic width={20} height={20} aria-hidden />
            {t('Speak')}
          </button>
        )}
        {listening && <RecordingPanel byModel={byModel} startedAt={startedAt} meter={meter} onStop={listen} onDiscard={byModel ? discard : undefined} />}
        {note && (
          <Notice>
            <p role="alert">{note}</p>
          </Notice>
        )}
        {error &&
          (error === 'no-audio' ? (
            <AiError
              error={error}
              actions={[
                { label: t('Change model'), onClick: changeModel },
                { label: t('Use browser speech recognition'), onClick: toBrowserSpeech },
              ]}
            />
          ) : (
            <AiError
              error={error}
              onRetry={() => {
                const audio = lastAudio.current && !state.text.trim() ? lastAudio.current : undefined
                // A provider change clears the consent: ask again before sending.
                withAiConsent(() => void create(audio))
              }}
              manualLabel={t('To the search')}
              onManual={onSearch}
            />
          ))}
      </div>
      <div className="sticky bottom-0 mt-auto border-t border-line bg-surface px-4 py-3">
        <AiFooter busy={busy} status={t('Making a suggestion …')} onCancel={request.cancel}>
          <button
            type="button"
            className="btn btn-primary w-full"
            disabled={!state.text.trim() || !online || listening}
            onClick={() => withAiConsent(() => void create())}
          >
            {t('Make a suggestion')}
          </button>
        </AiFooter>
      </div>
    </div>
  )
}

const clock = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/** Bars of the live microphone level, set through `--level` by the recorder (no re-render per frame). */
const METER = [0.45, 0.7, 1, 0.85, 0.6, 0.9, 0.5]

/**
 * While the microphone is on: a large stop button with a soft pulse, the running time (with the limit when it is a
 * recording), a level meter that moves with the voice, and - for recordings - a way to drop it without sending.
 */
function RecordingPanel({
  byModel,
  startedAt,
  meter,
  onStop,
  onDiscard,
}: {
  byModel: boolean
  startedAt: number
  meter: RefObject<HTMLDivElement | null>
  onStop(): void
  onDiscard?: () => void
}) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(id)
  }, [])
  const elapsed = now - startedAt
  return (
    <div className="rounded-card bg-surface-2 p-4" data-testid="recording">
      <div className="flex items-center gap-4">
        <button
          type="button"
          aria-label={t('Stop')}
          onClick={onStop}
          className="pressable relative grid h-16 w-16 shrink-0 place-items-center rounded-full bg-accent text-on-accent"
        >
          <span aria-hidden className="absolute inset-0 animate-ping rounded-full bg-accent opacity-30 motion-reduce:hidden" />
          <IconStop width={28} height={28} aria-hidden className="relative" />
        </button>
        <div className="min-w-0 flex-1">
          <p role="status" className="flex items-center gap-2 text-body font-semibold">
            <span aria-hidden className="h-2.5 w-2.5 shrink-0 animate-pulse rounded-full bg-accent motion-reduce:animate-none" />
            {byModel ? t('Recording') : t('Listening')}
            <span className="ml-auto font-normal tabular-nums text-muted">
              {clock(elapsed)}
              {byModel ? ` / ${clock(MAX_RECORD_MS)}` : ''}
            </span>
          </p>
          {byModel && (
            <div ref={meter} aria-hidden className="mt-2 flex h-6 items-center gap-1" style={{ '--level': '0' } as CSSProperties}>
              {METER.map((f, i) => (
                <span
                  key={i}
                  className="h-full w-1.5 rounded-full bg-accent transition-transform duration-75"
                  style={{ transform: `scaleY(max(0.15, calc(var(--level) * ${f})))` }}
                />
              ))}
            </div>
          )}
          <p className="mt-1 text-label text-muted">{t('Speak now. Tap stop when you are done.')}</p>
        </div>
      </div>
      {onDiscard && (
        <button type="button" className="btn-text -mb-2 -ml-3 mt-1" onClick={onDiscard}>
          {t('Discard recording')}
        </button>
      )}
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
  // Summed and rounded like the plate (plateNutrients), so this preview and the plate show the same numbers.
  const sum = sumNutrients(found.map(lineNutrients))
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
          <p className="text-body tabular-nums" data-testid="describe-sum">
            <MacroLine values={sum} />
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
