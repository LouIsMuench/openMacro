import type { AiError } from './provider'

/** English text key of an AI error (translated by the UI via t()); `cancelled` shows nothing. */
export function aiErrorText(error: AiError): string | null {
  switch (error) {
    case 'no-key':
      return 'Add your API key under More → AI assistant.'
    case 'invalid-key':
      return 'The provider rejected the key. Check it under More → AI assistant.'
    case 'no-credit':
      return 'The provider reports no credit left on this key. Top it up at the provider.'
    case 'bad-model':
      return 'The provider does not know this model. Check the model ID under More → AI assistant.'
    case 'no-audio':
      return 'This model cannot listen to audio.'
    case 'rate-limit':
      return 'The provider’s limit is reached. Try again in a moment.'
    case 'overloaded':
    case 'server':
      return 'The provider is busy right now. Try again or enter it by hand.'
    case 'offline':
      return 'No connection. Enter it by hand or try again later.'
    case 'timeout':
      return 'That took too long. Try again or enter it by hand.'
    case 'refused':
    case 'bad-response':
    case 'truncated':
      return 'No usable answer came back. Enter it by hand.'
    case 'cancelled':
      return null
  }
}
