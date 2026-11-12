import type { AiError, AiRequest } from '../../lib/ai/provider'
import type { LabelResult, ParseResult, SuggestResult } from '../../lib/ai/schemas'
import { validateLabel, validateParse, validatePing, validateSuggestions, type Valid } from '../../lib/ai/validate'
import { useStore } from '../../store/useStore'
import { getProvider } from './index'

/**
 * The only place that sends an AI request: checks the consent, asks the provider and passes the answer through
 * the matching validation. An invalid answer is `bad-response`.
 */
export class NeedsConsentError extends Error {
  constructor() {
    super('needs-consent')
    this.name = 'NeedsConsentError'
  }
}

type Kinds = {
  ping: { ok: boolean }
  parse: ParseResult
  label: LabelResult
  suggest: SuggestResult
}
export type AiKind = keyof Kinds
export type AiOutcome<T> = { ok: true; value: T } | { ok: false; error: AiError }

export async function runAi<K extends AiKind>(
  kind: K,
  request: AiRequest,
  signal: AbortSignal,
  ctx: { candidateIds?: ReadonlySet<string> } = {},
): Promise<AiOutcome<Kinds[K]>> {
  // "Test" on the settings page sends only "ping": no data of the user, so no consent needed for it.
  if (kind !== 'ping' && !useStore.getState().settings.ai?.consentAt) throw new NeedsConsentError()
  const provider = await getProvider()
  const r = await provider.complete(request, { signal })
  if (!r.ok) return r
  const checked: Valid<unknown> =
    kind === 'ping'
      ? validatePing(r.json)
      : kind === 'parse'
        ? validateParse(r.json)
        : kind === 'label'
          ? validateLabel(r.json)
          : validateSuggestions(r.json, ctx.candidateIds ?? new Set())
  return checked.ok ? { ok: true, value: checked.value as Kinds[K] } : { ok: false, error: 'bad-response' }
}
