import { useState } from 'react'
import { IconInfo } from '../../components/icons'
import { checkServer, isInsecureSyncUrl, type HealthResult } from '../../lib/api'
import { aiRoute } from '../../platform/ai'
import type { Settings as AppSettings } from '../../lib/appState'
import { syncNow } from '../../store/boot'
import { useStore } from '../../store/useStore'
import { useUI } from '../../store/useUI'
import { locale, t } from '../../i18n'
import { Section } from './shared'

/** Where AI requests go: direct, or the sync server at its address ("Via my server" counts only while syncing). */
const aiRecipient = (s: Pick<AppSettings, 'ai' | 'syncMode' | 'serverUrl'>) => (aiRoute(s) === 'server' ? `server:${s.serverUrl}` : 'direct')

export function SyncSettings() {
  const settings = useStore((s) => s.settings)
  // Sync mode or server address can move AI requests to another recipient: then the consent is asked again.
  const updateSettings = (patch: Partial<AppSettings>) => {
    const cur = useStore.getState().settings
    const next = { ...cur, ...patch }
    const ai = cur.ai?.consentAt && aiRecipient(cur) !== aiRecipient(next) ? { ai: { ...cur.ai, consentAt: undefined } } : {}
    useStore.getState().updateSettings({ ...patch, ...ai })
  }
  const sync = useUI((s) => s.sync)
  const [url, setUrl] = useState(settings.serverUrl)
  const [token, setToken] = useState(settings.syncToken)
  const [test, setTest] = useState<HealthResult | 'busy' | null>(null)
  const server = settings.syncMode === 'server'

  return (
    <Section title={t('Storage & Sync')}>
      <div className="mb-3 grid gap-2">
        {(
          [
            ['local', t('Standalone Local Mode'), t('No server. Everything stays in this browser (IndexedDB).')],
            ['server', t('Self-Hosted Pi Sync'), t('Syncs with your own openMacro server.')],
          ] as const
        ).map(([mode, title, desc]) => (
          <button
            key={mode}
            role="radio"
            aria-checked={settings.syncMode === mode}
            onClick={() => updateSettings(mode === 'server' ? { syncMode: 'server', serverUrl: url, syncToken: token } : { syncMode: 'local' })}
            className={`rounded-control border p-3 text-left ${settings.syncMode === mode ? 'chip-selected border-transparent' : 'border-line'}`}
          >
            <div className={`text-body font-medium ${settings.syncMode === mode ? 'text-accent' : ''}`}>{title}</div>
            <div className="text-label text-muted">{desc}</div>
          </button>
        ))}
      </div>
      <div className="space-y-2">
        <label className="block">
          <span className="text-label text-muted">{t('Server URL')}</span>
          <input
            className="field"
            placeholder="/api or https://pi.tailnet.ts.net/api"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            onBlur={() => url !== settings.serverUrl && updateSettings({ serverUrl: url })}
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
          />
        </label>
        <label className="block">
          <span className="text-label text-muted">{t('Sync token (optional)')}</span>
          <input
            className="field"
            type="password"
            autoComplete="off"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            onBlur={() => token !== settings.syncToken && updateSettings({ syncToken: token })}
          />
        </label>
        <div className="grid grid-cols-2 gap-2">
          <button
            className="btn"
            disabled={!url.trim() || test === 'busy'}
            onClick={async () => {
              setTest('busy')
              setTest(await checkServer({ serverUrl: url, syncToken: token }))
            }}
          >
            {test === 'busy' ? t('Testing…') : t('Test connection')}
          </button>
          <button className="btn" disabled={!server} onClick={() => void syncNow()}>
            {t('Sync now')}
          </button>
        </div>
        {test && test !== 'busy' && (
          <p className="flex items-start gap-1.5 text-label">
            {test.ok ? (
              `✓ ${t('Connected')} – ${test.hasState ? t('server already has data') : t('server is still empty')}`
            ) : (
              <>
                <IconInfo width={16} height={16} className="mt-px shrink-0" />
                {test.error}
              </>
            )}
          </p>
        )}
        <p className="text-label text-muted">
          {t('Status:')} {sync.state === 'local' ? t('local') : sync.state}
          {'lastSyncedAt' in sync && sync.lastSyncedAt ? ` · ${t('last {date}', { date: new Date(sync.lastSyncedAt).toLocaleTimeString(locale()) })}` : ''}
          {sync.state === 'error' ? ` · ${sync.error}` : ''}
        </p>
        {isInsecureSyncUrl(url) && (
          <p className="flex items-start gap-1.5 rounded-control bg-surface-2 p-2 text-label" role="alert">
            <IconInfo width={16} height={16} className="mt-px shrink-0" />
            {t(
              'This address uses plain http://, so your token and all data travel unencrypted. Use https:// (e.g. via Tailscale) unless the server runs on this device.',
            )}
          </p>
        )}
        <p className="text-micro text-muted">
          {t(
            'Changes from several devices are merged per day, entry, food and meal; if the same item changed on both, the newer one wins. An empty device takes the server data.',
          )}
        </p>
        <p className="text-micro text-muted">
          {t(
            'The very first sync of a device (or after this update) combines both sides completely – entries you deleted on only one device may come back once.',
          )}
        </p>
      </div>
    </Section>
  )
}
