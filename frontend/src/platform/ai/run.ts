import type { AiFeature } from '../../lib/ai/models'
import type { AiError, AiRequest } from '../../lib/ai/provider'
import type { LabelResult, ParseResult, PlanResult, SuggestResult } from '../../lib/ai/schemas'
import { validateLabel, validateParse, validatePing, validatePlan, validateSuggestions, type Valid } from '../../lib/ai/validate'
import { useStore } from '../../store/useStore'
import { getProvider } from './index'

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
type AiKind = keyof Kinds
type Ctx = { candidateIds?: ReadonlySet<string>; slotIds?: readonly string[] }

/** Which assigned model answers which kind of request (the connection test uses the text model). */
const FEATURE_OF: Record<AiKind, AiFeature> = {
  ping: 'describe',
  parse: 'describe',
  speech: 'speech',
  label: 'label',
  suggest: 'suggest',
  plan: 'suggest',
}

/** The validation each kind of answer passes. */
const VALIDATE: { [K in AiKind]: (json: unknown, ctx: Ctx) => Valid<Kinds[K]> } = {
  ping: validatePing,
  parse: validateParse,
  speech: validateParse,
  label: validateLabel,
  suggest: (json, ctx) => validateSuggestions(json, ctx.candidateIds ?? new Set()),
  plan: (json, ctx) => validatePlan(json, ctx.candidateIds ?? new Set(), ctx.slotIds ?? []),
}

type AiOutcome<T> = { ok: true; value: T } | { ok: false; error: AiError }

/**
 * The only place that sends an AI request: checks the consent, asks the provider and passes the answer through
 * the matching validation. An invalid answer is `bad-response`.
 */
export async function runAi<K extends AiKind>(kind: K, request: AiRequest, signal: AbortSignal, ctx: Ctx = {}): Promise<AiOutcome<Kinds[K]>> {
  // "Test" on the settings page sends only "ping": no data of the user, so no consent needed for it.
  if (kind !== 'ping' && !useStore.getState().settings.ai?.consentAt) throw new NeedsConsentError()
  const provider = await getProvider(FEATURE_OF[kind])
  const r = await provider.complete(request, { signal })
  if (!r.ok) return r
  const checked: Valid<Kinds[K]> = VALIDATE[kind](r.json, ctx)
  return checked.ok ? { ok: true, value: checked.value } : { ok: false, error: 'bad-response' }
}
