import type { AiError, AiRequest } from '../../lib/ai/provider'
import type { LabelResult, ParseResult, PlanResult, SuggestResult } from '../../lib/ai/schemas'
import type { AiFeature } from '../../lib/ai/models'
import { validateLabel, validateParse, validatePing, validatePlan, validateSuggestions, type Valid } from '../../lib/ai/validate'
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
  speech: ParseResult
  label: LabelResult
  suggest: SuggestResult
  plan: PlanResult
}
export type AiKind = keyof Kinds

/** Which assigned model answers which kind of request (the connection test uses the text model). */
export const FEATURE_OF: Record<AiKind, AiFeature> = {
  ping: 'describe',
  parse: 'describe',
  speech: 'speech',
  label: 'label',
  suggest: 'suggest',
  plan: 'suggest',
}
export type AiOutcome<T> = { ok: true; value: T } | { ok: false; error: AiError }

export async function runAi<K extends AiKind>(
  kind: K,
  request: AiRequest,
  signal: AbortSignal,
  ctx: { candidateIds?: ReadonlySet<string>; slotIds?: readonly string[]; feature?: AiFeature } = {},
): Promise<AiOutcome<Kinds[K]>> {
  // "Test" on the settings page sends only "ping": no data of the user, so no consent needed for it.
  const feature = ctx.feature
  if (kind !== 'ping' && !useStore.getState().settings.ai?.consentAt) throw new NeedsConsentError()
  const provider = await getProvider(feature ?? FEATURE_OF[kind])
  const r = await provider.complete(request, { signal })
  if (!r.ok) return r
  const checked: Valid<unknown> =
    kind === 'ping'
      ? validatePing(r.json)
      : kind === 'parse' || kind === 'speech'
        ? validateParse(r.json)
        : kind === 'label'
          ? validateLabel(r.json)
          : kind === 'plan'
            ? validatePlan(r.json, ctx.candidateIds ?? new Set(), ctx.slotIds ?? [])
            : validateSuggestions(r.json, ctx.candidateIds ?? new Set())
  return checked.ok ? { ok: true, value: checked.value as Kinds[K] } : { ok: false, error: 'bad-response' }
}
