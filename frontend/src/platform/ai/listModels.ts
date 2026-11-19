import { aiEndpoint } from '../../lib/ai/defaults'
import { parseModelsResponse, type ListedModel } from '../../lib/ai/models'
import { aiConnection } from './index'

type ModelListResult = { ok: true; models: ListedModel[] } | { ok: false }

/**
 * Live list of the provider's models: `GET {baseUrl}/models` (OpenRouter-compatible), or through the own server.
 * Any failure (offline, blocked address, no list) is just `{ ok: false }`: the settings page then offers a manual ID.
 */
export async function fetchModelList(signal: AbortSignal): Promise<ModelListResult> {
  const { base, token } = aiEndpoint(await aiConnection())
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
