import { useEffect, useRef, useState } from 'react'
import { ConfirmSheet } from '../../components/ConfirmSheet'
import { Segmented } from '../../components/Segmented'
import { IconInfo } from '../../components/icons'
import { Notice } from '../../components/ui/Notice'
import { Switch } from '../../components/ui/Switch'
import { useFieldNote } from '../../components/useFieldNote'
import { t, type TKey } from '../../i18n'
import { AI_PROVIDERS, CHEAP_AI_MODEL, DEFAULT_AI_MODEL, providerOf, type AiProviderId } from '../../lib/ai/defaults'
import { aiErrorText } from '../../lib/ai/errors'
import { PING_SCHEMA } from '../../lib/ai/schemas'
import type { AiSettings as AiSettingsValue } from '../../lib/appState'
import { isNative } from '../../platform'
import { aiRoute } from '../../platform/ai'
import { runAi } from '../../platform/ai/run'
import { clearAiKey, getAiKey, isSessionKey, maskKey, setAiKey } from '../../platform/secrets'
import { useStore } from '../../store/useStore'
import { useUI } from '../../store/useUI'

type TestState = { state: 'idle' } | { state: 'running' } | { state: 'ok' } | { state: 'error'; text: string }

/** More → AI assistant (6.3): on/off, key, provider, model, route, speech, and what leaves the device. */
export function AiSettings() {
  const ai = useStore((s) => s.settings.ai)
  const syncMode = useStore((s) => s.settings.syncMode)
  const enabled = !!ai?.enabled
  const update = (patch: Partial<AiSettingsValue>) => {
    const cur = useStore.getState().settings.ai
    useStore.getState().updateSettings({ ai: { enabled: false, ...cur, ...patch } })
  }
  return (
    <div className="space-y-3 pt-2">
      <section className="rounded-card bg-surface p-4">
        <div className="flex min-h-11 items-center gap-4">
          <span className="flex-1 text-body font-semibold">{t('AI assistant')}</span>
          <Switch checked={enabled} label={t('AI assistant')} onChange={(on) => update({ enabled: on })} />
        </div>
        <p className="mt-1 text-label text-muted">
          {t('Optional. Turns typed or spoken text and label photos into editable suggestions. Needs your own API key.')}
        </p>
      </section>
      {enabled && (
        <>
          <KeySection />
          <ProviderSection update={update} />
          {syncMode === 'server' && (
            <section className="space-y-2 rounded-card bg-surface p-4">
              <h2 className="text-body font-semibold">{t('Route')}</h2>
              <Segmented
                label={t('Route')}
                stretch
                value={aiRoute({ ai, syncMode })}
                onChange={(v) => update({ route: v === 'server' ? 'server' : undefined })}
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
              <Switch checked={!!ai?.speech} label={t('Speech input')} onChange={(on) => update({ speech: on || undefined })} />
            </div>
            <p className="mt-1 text-label text-muted">{t('Speech is turned into text by your browser or phone, which may use its maker’s online service.')}</p>
          </section>
          <button type="button" className="btn-text" onClick={() => useUI.getState().set({ aiConsent: {} })}>
            {t('What leaves this device?')}
          </button>
        </>
      )}
    </div>
  )
}

/** API key: saved only masked (never shown again in clear text), test, delete. */
function KeySection() {
  const [stored, setStored] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const [sessionOnly, setSessionOnly] = useState(false)
  const [test, setTest] = useState<TestState>({ state: 'idle' })
  const [confirmDelete, setConfirmDelete] = useState(false)
  const abort = useRef<AbortController | null>(null)
  useEffect(() => {
    void getAiKey().then((k) => {
      setStored(k ? maskKey(k) : null)
      setSessionOnly(isSessionKey())
    })
    return () => abort.current?.abort()
  }, [])

  const save = async () => {
    if (!draft.trim()) return
    await setAiKey(draft, { sessionOnly })
    setStored(maskKey(draft))
    setDraft('')
    setTest({ state: 'idle' })
  }
  const runTest = async () => {
    abort.current?.abort()
    const ctrl = new AbortController()
    abort.current = ctrl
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
function ProviderSection({ update }: { update(patch: Partial<AiSettingsValue>): void }) {
  const ai = useStore((s) => s.settings.ai)
  const [picked, setPicked] = useState<AiProviderId>(providerOf(ai?.baseUrl))
  const [url, setUrl] = useState(picked === 'custom' ? (ai?.baseUrl ?? '') : '')
  const [model, setModel] = useState(ai?.model ?? '')
  const [ownModel, setOwnModel] = useState(!!ai?.model && ai.model !== CHEAP_AI_MODEL && ai.model !== DEFAULT_AI_MODEL)
  const urlNote = useFieldNote()
  const modelNote = useFieldNote()

  const pick = (p: AiProviderId) => {
    setPicked(p)
    setModel('')
    setOwnModel(false)
    // Another provider: the model of the old one does not fit.
    if (p === 'openrouter') update({ baseUrl: undefined, model: undefined })
    else if (p === 'openai') update({ baseUrl: AI_PROVIDERS.openai, model: undefined })
    else update({ baseUrl: url.trim() || undefined, model: undefined })
  }
  const saveUrl = () => {
    const v = url.trim()
    if (!v) return
    if (!/^https?:\/\/[^\s]+$/i.test(v)) return urlNote.invalid(t('Enter an address starting with http:// or https://'))
    if (v !== ai?.baseUrl) {
      update({ baseUrl: v })
      urlNote.saved()
    }
  }
  const saveModel = () => {
    const v = model.trim()
    if (v === (ai?.model ?? '')) return
    update({ model: v || undefined })
    modelNote.saved()
  }
  const modelField = (label: string, required: boolean) => (
    <label className="block">
      <span className="mb-1 block text-label text-muted">{label}</span>
      <input
        className="field"
        autoComplete="off"
        spellCheck={false}
        placeholder={t('e.g. {n}', { n: picked === 'openai' ? 'gpt-…' : picked === 'custom' ? 'llava' : DEFAULT_AI_MODEL })}
        value={model}
        aria-required={required}
        onChange={(e) => setModel(e.target.value)}
        onBlur={saveModel}
        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
      />
      {modelNote.view}
      {required && !ai?.model && <span className="block text-label">{t('Required for this provider.')}</span>}
    </label>
  )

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
        <p className="text-label text-muted">{t('Any service with an OpenAI-compatible API works.')}</p>
      </div>
      <div className="space-y-2">
        <h2 className="text-body font-semibold">{t('Model')}</h2>
        {picked === 'openrouter' ? (
          <>
            <Segmented
              label={t('Model')}
              stretch
              value={ai?.model === CHEAP_AI_MODEL ? 'cheap' : ownModel ? 'own' : 'accurate'}
              onChange={(v) => {
                setOwnModel(false)
                setModel('')
                update({ model: v === 'cheap' ? CHEAP_AI_MODEL : undefined })
              }}
              options={[
                ['accurate', t('Accurate')],
                ['cheap', t('Cheap')],
              ]}
            />
            <button type="button" className="btn-text -ml-3" aria-expanded={ownModel} onClick={() => setOwnModel((v) => !v)}>
              {t('Own model ID')}
            </button>
            {ownModel && modelField(t('Model ID'), false)}
          </>
        ) : (
          modelField(t('Model ID'), true)
        )}
        <p className="text-label text-muted">{t('The model must read images and return structured answers (JSON).')}</p>
      </div>
    </section>
  )
}
