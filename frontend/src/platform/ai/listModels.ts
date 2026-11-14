import { aiBaseUrl } from '../../lib/ai/defaults'
import { parseModelsResponse, type ListedModel } from '../../lib/ai/models'
import { aiRoute } from './index'
import { useStore } from '../../store/useStore'
import { getAiKey } from '../secrets'

export type ModelListResult = { ok: true; models: ListedModel[] } | { ok: false }

/**
 * Live list of the provider's models: `GET {baseUrl}/models` (OpenRouter-compatible), or through the own server.
 * Any failure (offline, blocked address, no list) is just `{ ok: false }`: the settings page then offers a manual ID.
 */
export async function fetchModelList(signal: AbortSignal): Promise<ModelListResult> {
  const s = useStore.getState().settings
  const viaServer = aiRoute(s) === 'server'
  const base = viaServer ? `${(s.serverUrl ?? '/api').replace(/\/+$/, '')}/ai/v1` : aiBaseUrl(s.ai?.baseUrl)
  const token = viaServer ? s.syncToken : await getAiKey()
  try {
    const res = await fetch(`${base}/models`, {
      signal: AbortSignal.any([signal, AbortSignal.timeout(15_000)]),
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
    if (!res.ok) return { ok: false }
    const models = parseModelsResponse(await res.json())
    return models.length ? { ok: true, models } : { ok: false }
  } catch {
    return { ok: false }
  }
}
