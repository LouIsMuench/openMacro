import { isNative } from './index'

/**
 * Speech to text for "Describe" (F1), off by default (More → AI assistant). The browser's SpeechRecognition (which
 * may use its maker's online service) or, in the Android app, `@capacitor-community/speech-recognition` (asks for
 * the microphone on first use). Nothing is recorded or stored by the app.
 */
type Recognition = {
  lang: string
  interimResults: boolean
  continuous: boolean
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
  start(): void
  stop(): void
}
type RecognitionCtor = new () => Recognition

const browserRecognition = (): RecognitionCtor | undefined => {
  const w = globalThis as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition
}

const plugin = () => import('@capacitor-community/speech-recognition')

export async function speechAvailable(): Promise<boolean> {
  if (!isNative()) return !!browserRecognition()
  try {
    const { SpeechRecognition } = await plugin()
    return (await SpeechRecognition.available()).available
  } catch {
    return false
  }
}

export interface ListenHandlers {
  lang: string
  onPartial(text: string): void
  onFinal(text: string): void
  onError(reason: 'denied' | 'nothing' | 'failed'): void
}

/** Starts listening; returns a function that stops it. */
export function startListening(h: ListenHandlers): () => void {
  if (isNative()) return startNative(h)
  const Ctor = browserRecognition()
  if (!Ctor) {
    h.onError('failed')
    return () => {}
  }
  const rec = new Ctor()
  rec.lang = h.lang
  rec.interimResults = true
  rec.continuous = false
  let text = ''
  let failed = false
  rec.onresult = (e) => {
    text = Array.from(e.results)
      .map((r) => r[0]?.transcript ?? '')
      .join(' ')
      .trim()
    h.onPartial(text)
  }
  rec.onerror = (e) => {
    failed = true
    h.onError(e.error === 'not-allowed' || e.error === 'service-not-allowed' ? 'denied' : e.error === 'no-speech' ? 'nothing' : 'failed')
  }
  rec.onend = () => {
    if (failed) return
    if (text) h.onFinal(text)
    else h.onError('nothing')
  }
  rec.start()
  return () => rec.stop()
}

function startNative(h: ListenHandlers): () => void {
  let stopped = false
  let text = ''
  let finished = false
  const handles: { remove(): Promise<void> }[] = []
  const finish = () => {
    if (finished) return
    finished = true
    for (const x of handles) void x.remove()
    if (text) h.onFinal(text)
    else h.onError('nothing')
  }
  void (async () => {
    const { SpeechRecognition } = await plugin()
    try {
      const perm = await SpeechRecognition.requestPermissions()
      if (perm.speechRecognition !== 'granted') {
        finished = true
        return h.onError('denied')
      }
      handles.push(
        await SpeechRecognition.addListener('partialResults', (d) => {
          text = (d.matches?.[0] ?? '').trim()
          h.onPartial(text)
        }),
      )
      // With partial results, start() returns at once; the end is the "stopped" listening state.
      handles.push(await SpeechRecognition.addListener('listeningState', (d) => d.status === 'stopped' && finish()))
      const r = await SpeechRecognition.start({ language: h.lang, partialResults: true, popup: false })
      if (r?.matches?.[0]) {
        text = r.matches[0].trim()
        finish()
      }
    } catch {
      if (!stopped && !finished) {
        finished = true
        for (const x of handles) void x.remove()
        h.onError('failed')
      }
    }
  })()
  return () => {
    stopped = true
    void plugin().then(({ SpeechRecognition }) => SpeechRecognition.stop().catch(() => {}))
  }
}
