import { useEffect, useMemo, useState } from 'react'
import { useAiRequest } from '../../components/ai/useAiRequest'
import { ConfirmSheet } from '../../components/ConfirmSheet'
import { Segmented } from '../../components/Segmented'
import { Chip } from '../../components/ui/Chip'
import { IconInfo } from '../../components/icons'
import { Notice } from '../../components/ui/Notice'
import { Switch } from '../../components/ui/Switch'
import { useFieldNote } from '../../components/useFieldNote'
import { t, type TKey } from '../../i18n'
import { AI_PROVIDERS, DEFAULT_AI_MODEL, aiBaseUrl, providerOf, type AiProviderId } from '../../lib/ai/defaults'
import { isInsecureSyncUrl } from '../../lib/api'
import {
  AI_FEATURES,
  autoAssignFeatures,
  filterModels,
  inputOf,
  migrateAiModels,
  missingInput,
  removeModel,
  type AiFeature,
  type AiInput,
  type ListedModel,
} from '../../lib/ai/models'
import { aiErrorText } from '../../lib/ai/errors'
import { PING_SCHEMA } from '../../lib/ai/schemas'
import type { AiSettings as AiSettingsValue } from '../../lib/appState'
import { isNative } from '../../platform'
import { aiRoute } from '../../platform/ai'
import { fetchModelList } from '../../platform/ai/listModels'
import { runAi } from '../../platform/ai/run'
import { clearAiKey, getAiKey, isSessionKey, maskKey, setAiKey } from '../../platform/secrets'
import { newId, useStore } from '../../store/useStore'
import { useUI } from '../../store/useUI'

type TestState = { state: 'idle' } | { state: 'running' } | { state: 'ok' } | { state: 'error'; text: string }

/** More → AI assistant (6.3): on/off, key, provider, model, route, speech, and what leaves the device. */
export function AiSettings() {
  const ai = useStore((s) => s.settings.ai)
  const syncMode = useStore((s) => s.settings.syncMode)
  const enabled = !!ai?.enabled
  // Bumped when a provider change removed the key: KeySection mounts afresh and shows why the key is gone.
  const [keyCleared, setKeyCleared] = useState(0)
  const update = async (patch: Partial<AiSettingsValue>) => {
    const originChanged = 'baseUrl' in patch && originOf(useStore.getState().settings.ai?.baseUrl) !== originOf(patch.baseUrl)
    // The key belongs to one provider: removed before the new address is in place, so it never goes there.
    // Always cleared (a failed read also says "no key"); the hint only when a key was there.
    if (originChanged) {
      const had = !!(await getAiKey())
      await clearAiKey()
      if (had) setKeyCleared((n) => n + 1)
    }
    const { settings } = useStore.getState()
    const cur = settings.ai
    const next: AiSettingsValue = { enabled: false, ...cur, ...patch }
    const routeChanged = aiRoute({ ai: cur, syncMode: settings.syncMode }) !== aiRoute({ ai: next, syncMode: settings.syncMode })
    // A new recipient: "What leaves this device" is shown again before the next request.
    if (originChanged || routeChanged) next.consentAt = undefined
    useStore.getState().updateSettings({ ai: next })
  }
  return (
    <div className="space-y-3 pt-2">
      <section className="rounded-card bg-surface p-4">
        <div className="flex min-h-11 items-center gap-4">
          <span className="flex-1 text-body font-semibold">{t('AI assistant')}</span>
          <Switch checked={enabled} label={t('AI assistant')} onChange={(on) => void update({ enabled: on })} />
        </div>
        <p className="mt-1 text-label text-muted">
          {t('Optional. Turns typed or spoken text and label photos into editable suggestions. Needs your own API key.')}
        </p>
      </section>
      {enabled && (
        <>
          <KeySection key={keyCleared} cleared={keyCleared > 0} />
          <ProviderSection update={update} />
          <ModelsSection />
          <AssignSection />
          {syncMode === 'server' && (
            <section className="space-y-2 rounded-card bg-surface p-4">
              <h2 className="text-body font-semibold">{t('Route')}</h2>
              <Segmented
                label={t('Route')}
                stretch
                value={aiRoute({ ai, syncMode })}
                onChange={(v) => void update({ route: v === 'server' ? 'server' : undefined })}
                options={[
                  ['direct', t('Direct')],
                  ['server', t('Via my server')],
                ]}
              />
              <p className="text-label text-muted">
                {aiRoute({ ai, syncMode }) === 'server' ? t('The key stays on your server only.') : t('The key stays on this device.')}
              </p>
            </section>
          )}
          <section className="rounded-card bg-surface p-4">
            <div className="flex min-h-11 items-center gap-4">
              <span className="flex-1 text-body">{t('Speech input')}</span>
              <Switch checked={!!ai?.speech} label={t('Speech input')} onChange={(on) => void update({ speech: on || undefined })} />
            </div>
            <p className="mt-1 text-label text-muted">
              {t(
                'Shows a microphone in “Describe”. With a model assigned to Speech, your recording is sent to it as audio. Without one, your browser or phone turns it into text and may use its maker’s online service.',
              )}
            </p>
          </section>
          <button type="button" className="btn-text" onClick={() => useUI.getState().set({ aiConsent: {} })}>
            {t('What leaves this device?')}
          </button>
        </>
      )}
    </div>
  )
}

/** Origin of the provider address (default OpenRouter); the raw address when it does not parse. */
function originOf(baseUrl: string | undefined): string {
  const url = aiBaseUrl(baseUrl)
  try {
    return new URL(url).origin
  } catch {
    return url
  }
}

/** API key: saved only masked (never shown again in clear text), test, delete. `cleared`: a provider change removed it. */
function KeySection({ cleared }: { cleared: boolean }) {
  const [stored, setStored] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const [sessionOnly, setSessionOnly] = useState(false)
  const [test, setTest] = useState<TestState>({ state: 'idle' })
  const [confirmDelete, setConfirmDelete] = useState(false)
  // "Removed because the provider changed": until the user saves or deletes a key here.
  const [removedHint, setRemovedHint] = useState(cleared)
  const request = useAiRequest()
  useEffect(() => {
    void getAiKey().then((k) => {
      setStored(k ? maskKey(k) : null)
      setSessionOnly(isSessionKey())
    })
  }, [])

  const save = async () => {
    if (!draft.trim()) return
    await setAiKey(draft, { sessionOnly })
    setRemovedHint(false)
    setStored(maskKey(draft))
    setDraft('')
    setTest({ state: 'idle' })
  }
  const runTest = async () => {
    const ctrl = request.start()
    setTest({ state: 'running' })
    const r = await runAi(
      'ping',
      { system: 'This is a connection test. Answer with {"ok": true}.', text: 'ping', schema: PING_SCHEMA, schemaName: 'ping' },
      ctrl.signal,
    )
    if (ctrl.signal.aborted) return
    if (r.ok) setTest({ state: 'ok' })
    else {
      const text = aiErrorText(r.error)
      setTest(text ? { state: 'error', text: t(text as TKey) } : { state: 'idle' })
    }
  }

  return (
    <section className="space-y-3 rounded-card bg-surface p-4">
      <label className="block">
        <span className="mb-1 block text-label text-muted">{t('API key')}</span>
        <input
          className="field"
          type="password"
          autoComplete="off"
          spellCheck={false}
          placeholder={stored ?? t('e.g. {n}', { n: 'sk-…' })}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && void save()}
        />
      </label>
      {removedHint && !stored && <Notice>{t('The API key was removed because the provider changed. Enter the key for the new provider.')}</Notice>}
      {stored && (
        <p className="text-label text-muted" data-testid="ai-key-mask">
          {t('Saved key: {mask}', { mask: stored })}
        </p>
      )}
      <div className="flex min-h-11 items-center gap-4">
        <span className="flex-1 text-body">{t('Remember for this session only')}</span>
        <Switch checked={sessionOnly} label={t('Remember for this session only')} onChange={setSessionOnly} />
      </div>
      <div className="grid grid-cols-3 gap-2">
        <button type="button" className="btn btn-primary" disabled={!draft.trim()} onClick={() => void save()}>
          {t('Save')}
        </button>
        <button type="button" className="btn" disabled={test.state === 'running'} onClick={() => void runTest()}>
          {test.state === 'running' ? t('Testing…') : t('Test')}
        </button>
        <button type="button" className="btn" disabled={!stored} onClick={() => setConfirmDelete(true)}>
          {t('Delete')}
        </button>
      </div>
      {test.state === 'ok' && (
        <p role="status" className="text-label">
          {t('Key works')}
        </p>
      )}
      {test.state === 'error' && (
        <p role="alert" className="flex gap-1.5 text-label">
          <IconInfo width={16} height={16} className="mt-0.5 shrink-0" aria-hidden />
          {test.text}
        </p>
      )}
      <Notice>
        {isNative()
          ? t('Stored encrypted in the Android Keystore. Create a key just for openMacro and set a spending limit at the provider.')
          : t('A browser cannot protect a key as well as the phone app. Create a key just for openMacro and set a spending limit at the provider.')}
      </Notice>
      <ConfirmSheet
        open={confirmDelete}
        title={t('Delete the API key?')}
        text={t('AI features stay off until you add a key again.')}
        confirmLabel={t('Delete key')}
        cancelLabel={t('Cancel')}
        safe="cancel"
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => {
          setConfirmDelete(false)
          void clearAiKey().then(() => {
            setRemovedHint(false)
            setStored(null)
            setTest({ state: 'idle' })
            useUI.getState().showToast(t('API key deleted'))
          })
        }}
      />
    </section>
  )
}

/** Provider (OpenRouter | OpenAI | own address) and model. */
function ProviderSection({ update }: { update(patch: Partial<AiSettingsValue>): Promise<void> }) {
  const ai = useStore((s) => s.settings.ai)
  const [picked, setPicked] = useState<AiProviderId>(providerOf(ai?.baseUrl))
  const [url, setUrl] = useState(picked === 'custom' ? (ai?.baseUrl ?? '') : '')
  const urlNote = useFieldNote()

  const pick = (p: AiProviderId) => {
    setPicked(p)
    // Another provider: the saved models of the old one do not fit.
    const none = { model: undefined, models: [], assign: undefined }
    if (p === 'openrouter') void update({ baseUrl: undefined, ...none })
    else if (p === 'openai') void update({ baseUrl: AI_PROVIDERS.openai, ...none })
    else void update({ baseUrl: url.trim() || undefined, ...none })
  }
  const saveUrl = () => {
    const v = url.trim()
    if (!v) return
    if (!/^https?:\/\/[^\s]+$/i.test(v)) return urlNote.invalid(t('Enter an address starting with http:// or https://'))
    if (v !== ai?.baseUrl) {
      void update({ baseUrl: v })
      urlNote.saved()
    }
  }
  return (
    <section className="space-y-5 rounded-card bg-surface p-4">
      <div className="space-y-2">
        <h2 className="text-body font-semibold">{t('Provider')}</h2>
        <Segmented
          label={t('Provider')}
          stretch
          size="sm"
          value={picked}
          onChange={pick}
          options={[
            ['openrouter', 'OpenRouter'],
            ['openai', 'OpenAI'],
            ['custom', t('Own address')],
          ]}
        />
        {picked === 'custom' && (
          <label className="block pt-1">
            <span className="mb-1 block text-label text-muted">{t('API address')}</span>
            <input
              className="field"
              type="url"
              autoComplete="off"
              spellCheck={false}
              placeholder="https://…/v1"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              onBlur={saveUrl}
              onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
            />
            {urlNote.view}
            {!isNative() && (
              <span className="mt-1 block text-label text-muted">
                {t('This web version can only reach OpenRouter and OpenAI. Other addresses work in the Android app or when you host openMacro yourself.')}
              </span>
            )}
          </label>
        )}
        {picked === 'custom' && isInsecureSyncUrl(url) && (
          <Notice>
            {t('This address uses plain http://, so your API key and what you send travel unencrypted. Use https:// unless the server runs on this device.')}
          </Notice>
        )}
        <p className="text-label text-muted">{t('Any service with an OpenAI-compatible API works.')}</p>
      </div>
    </section>
  )
}

/** Writes `settings.ai` after the old single model was migrated (once). */
function mutateAi(fn: (ai: AiSettingsValue) => AiSettingsValue) {
  const cur = migrateAiModels({ enabled: false, ...useStore.getState().settings.ai }, newId)
  useStore.getState().updateSettings({ ai: fn(cur) })
}

const FEATURE_LABEL: Record<AiFeature, TKey> = {
  label: 'Label photo',
  describe: 'Describe',
  speech: 'Speech',
  suggest: 'What fits?',
}
const INPUT_LABEL: Record<AiInput, TKey> = { image: 'Image', audio: 'Audio' }

function Badges({ input }: { input?: AiInput[] }) {
  if (!input?.length) return null
  return (
    <>
      {input.map((i) => (
        <span key={i} className="rounded-full bg-surface-2 px-2 py-0.5 text-micro">
          {t(INPUT_LABEL[i])}
        </span>
      ))}
    </>
  )
}

/** Saved models: own names, remove, and adding from the live list or by ID. */
function ModelsSection() {
  const ai = useStore((s) => s.settings.ai)
  const models = migrateAiModels({ enabled: false, ...ai }).models ?? []
  const [adding, setAdding] = useState(false)
  return (
    <section className="space-y-3 rounded-card bg-surface p-4">
      <h2 className="text-body font-semibold">{t('Models')}</h2>
      {models.length === 0 ? (
        <p className="text-label text-muted">
          {providerOf(ai?.baseUrl) === 'openrouter'
            ? t('No model saved. The default model {model} is used.', { model: DEFAULT_AI_MODEL })
            : t('Add a model. This provider has no default.')}
        </p>
      ) : (
        <ul className="space-y-3">
          {models.map((m) => (
            <li key={m.id} className="space-y-1">
              <label className="block">
                <span className="mb-1 block text-label text-muted">{t('Name')}</span>
                <input
                  className="field"
                  autoComplete="off"
                  defaultValue={m.name}
                  aria-label={t('Name of {id}', { id: m.modelId })}
                  onBlur={(e) => {
                    const name = e.target.value.trim() || m.modelId
                    if (name !== m.name) mutateAi((cur) => ({ ...cur, models: cur.models?.map((x) => (x.id === m.id ? { ...x, name } : x)) }))
                  }}
                  onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
                />
              </label>
              <div className="flex flex-wrap items-center gap-1.5 text-label text-muted">
                <span className="break-all">{m.modelId}</span>
                <Badges input={m.input} />
                <button
                  type="button"
                  className="btn-text ml-auto"
                  onClick={() => {
                    // `ai` is device-local, so the store's checkpoint does not cover it: undo restores it directly —
                    // only the models and their assignment, never an older address, route or consent.
                    let before: Pick<AiSettingsValue, 'models' | 'assign'> = {}
                    mutateAi((cur) => {
                      before = { models: cur.models, assign: cur.assign }
                      return removeModel(cur, m.id)
                    })
                    useUI.getState().showToast(t('Model removed'), { label: t('Undo'), run: () => mutateAi((cur) => ({ ...cur, ...before })) })
                  }}
                >
                  {t('Remove')}
                  <span className="sr-only"> {m.name}</span>
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {adding ? (
        <AddModel onDone={() => setAdding(false)} />
      ) : (
        <button type="button" className="btn" onClick={() => setAdding(true)}>
          {t('Add model')}
        </button>
      )}
    </section>
  )
}

function AddModel({ onDone }: { onDone(): void }) {
  const [list, setList] = useState<ListedModel[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [query, setQuery] = useState('')
  const [image, setImage] = useState(false)
  const [audio, setAudio] = useState(false)
  const [manual, setManual] = useState('')
  useEffect(() => {
    const ctrl = new AbortController()
    void fetchModelList(ctrl.signal).then((r) => {
      if (ctrl.signal.aborted) return
      if (r.ok) setList(r.models)
      else setFailed(true)
    })
    return () => ctrl.abort()
  }, [])
  const shown = useMemo(() => filterModels(list ?? [], query, { image, audio }), [list, query, image, audio])
  const add = (modelId: string, name: string, input?: AiInput[]) => {
    const id = newId()
    mutateAi((cur) => {
      const first = !(cur.models ?? []).length
      // The first model goes to every feature that has none yet ("Speech" only if it takes audio).
      const assign = first ? { ...Object.fromEntries(autoAssignFeatures(input).map((f) => [f, id])), ...cur.assign } : cur.assign
      return { ...cur, models: [...(cur.models ?? []), { id, modelId, name, ...(input ? { input } : {}) }], assign }
    })
    useUI.getState().showToast(t('Model saved'))
    onDone()
  }
  return (
    <div className="space-y-3">
      {!list && !failed && <p className="text-label text-muted">{t('Loading models…')}</p>}
      {failed && <Notice>{t('The model list could not be loaded. Enter the model ID by hand.')}</Notice>}
      {list && (
        <>
          <input
            className="field"
            type="search"
            autoComplete="off"
            aria-label={t('Search models')}
            placeholder={t('Search models')}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <div className="flex gap-2">
            <Chip selected={image} onClick={() => setImage((v) => !v)}>
              {t('Image')}
            </Chip>
            <Chip selected={audio} onClick={() => setAudio((v) => !v)}>
              {t('Audio')}
            </Chip>
          </div>
          <ul className="max-h-72 space-y-1 overflow-y-auto" aria-label={t('Search results')}>
            {shown.slice(0, 60).map((m) => (
              <li key={m.modelId}>
                <button
                  type="button"
                  className="hit-44 flex w-full flex-col items-start rounded-control bg-surface-2 px-3 py-2 text-left"
                  onClick={() => add(m.modelId, m.name, inputOf(m))}
                >
                  <span className="text-body">{m.name}</span>
                  <span className="flex flex-wrap items-center gap-1.5 text-label text-muted">
                    <span className="break-all">{m.modelId}</span>
                    <Badges input={inputOf(m)} />
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {shown.length === 0 && <p className="text-label text-muted">{t('No model found.')}</p>}
          {shown.length > 60 && <p className="text-label text-muted">{t('Showing 60. Narrow the search.')}</p>}
        </>
      )}
      <label className="block">
        <span className="mb-1 block text-label text-muted">{t('Model ID')}</span>
        <input
          className="field"
          autoComplete="off"
          spellCheck={false}
          placeholder={t('e.g. {n}', { n: DEFAULT_AI_MODEL })}
          value={manual}
          onChange={(e) => setManual(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && manual.trim() && add(manual.trim(), manual.trim())}
        />
      </label>
      <div className="grid grid-cols-2 gap-2">
        {/* Plain: the key's "Save" is the page's one primary button. */}
        <button type="button" className="btn" disabled={!manual.trim()} onClick={() => add(manual.trim(), manual.trim())}>
          {t('Add by ID')}
        </button>
        <button type="button" className="btn" onClick={onDone}>
          {t('Cancel')}
        </button>
      </div>
    </div>
  )
}

/** Which saved model answers which feature, with a warning when it does not report the needed input. */
function AssignSection() {
  const ai = useStore((s) => s.settings.ai)
  const migrated = migrateAiModels({ enabled: false, ...ai })
  const models = migrated.models ?? []
  if (!models.length) return null
  return (
    <section className="space-y-3 rounded-card bg-surface p-4">
      <h2 className="text-body font-semibold">{t('Model per feature')}</h2>
      {AI_FEATURES.map((f) => {
        const missing = missingInput(migrated, f)
        return (
          <div key={f} className="space-y-1">
            <label className="block">
              <span className="mb-1 block text-label text-muted">{t(FEATURE_LABEL[f])}</span>
              <select
                className="field"
                data-testid={`ai-assign-${f}`}
                value={migrated.assign?.[f] ?? ''}
                onChange={(e) => {
                  const v = e.target.value
                  mutateAi((cur) => ({ ...cur, assign: { ...cur.assign, [f]: v || undefined } }))
                }}
              >
                <option value="">{t('Default model')}</option>
                {models.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </label>
            {missing && (
              <p role="status" className="flex gap-1.5 text-label">
                <IconInfo width={16} height={16} className="mt-0.5 shrink-0" aria-hidden />
                {missing === 'audio' ? t('This model does not report audio input.') : t('This model does not report image input.')}
              </p>
            )}
          </div>
        )
      })}
    </section>
  )
}
