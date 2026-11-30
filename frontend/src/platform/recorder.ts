import { bytesToBase64, encodeWav, formatOfMime, MAX_RECORD_MS, pickRecorderType, resample, SPEECH_RATE, toMono } from '../lib/ai/audio'
import type { AiAudio } from '../lib/ai/provider'

/**
 * Records the microphone with MediaRecorder (browser and Android WebView — Capacitor's WebChromeClient asks for
 * RECORD_AUDIO on first use) for the "Speech" model. Nothing is stored: the recording lives in memory until it is
 * sent. The recording is converted to 16 kHz mono WAV when the browser can decode it (every provider takes WAV);
 * otherwise the recorded container is sent as it is.
 */
export const recorderAvailable = () => typeof MediaRecorder !== 'undefined' && !!navigator.mediaDevices?.getUserMedia

export type RecordFail = 'denied' | 'nothing' | 'failed'

export interface Recording {
  /** Stops and delivers the audio (or the reason it failed). */
  stop(): void
  /** Stops and drops the recording. */
  cancel(): void
}

async function toAiAudio(blob: Blob): Promise<AiAudio> {
  const bytes = new Uint8Array(await blob.arrayBuffer())
  try {
    const Ctx = globalThis.AudioContext ?? (globalThis as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctx) throw new Error('no AudioContext')
    const ctx = new Ctx()
    try {
      const buf = await ctx.decodeAudioData(bytes.buffer.slice(0) as ArrayBuffer)
      const channels = Array.from({ length: buf.numberOfChannels }, (_, i) => buf.getChannelData(i))
      const pcm = resample(toMono(channels), buf.sampleRate, SPEECH_RATE)
      return { format: 'wav', base64: bytesToBase64(encodeWav(pcm, SPEECH_RATE)) }
    } finally {
      void ctx.close()
    }
  } catch {
    const format = formatOfMime(blob.type)
    if (!format) throw new Error('unknown audio format')
    return { format, base64: bytesToBase64(bytes) }
  }
}

/**
 * Loudness of the microphone, 0 … 1, about once per frame — only for showing that the app hears something. Nothing
 * is kept. Returns the function that ends it.
 */
function watchLevel(stream: MediaStream, onLevel: (level: number) => void): () => void {
  try {
    const Ctx = globalThis.AudioContext ?? (globalThis as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctx) return () => {}
    const ctx = new Ctx()
    const analyser = ctx.createAnalyser()
    analyser.fftSize = 512
    ctx.createMediaStreamSource(stream).connect(analyser)
    const data = new Uint8Array(analyser.fftSize)
    let raf = 0
    const tick = () => {
      analyser.getByteTimeDomainData(data)
      let sum = 0
      for (const v of data) sum += ((v - 128) / 128) ** 2
      // Speech sits around 0.02 – 0.2 RMS: stretched so a normal voice fills most of the meter.
      onLevel(Math.min(1, Math.sqrt(sum / data.length) * 5))
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    let ended = false
    return () => {
      if (ended) return
      ended = true
      cancelAnimationFrame(raf)
      onLevel(0)
      ctx.close().catch(() => {})
    }
  } catch {
    return () => {}
  }
}

/** Starts recording; `onDone` gets the audio once `stop()` was called (or after the longest recording time). */
export async function startRecording(h: {
  onDone(audio: AiAudio): void
  onError(why: RecordFail): void
  onLevel?(level: number): void
}): Promise<Recording | null> {
  let stream: MediaStream
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true })
  } catch (e) {
    h.onError((e as DOMException)?.name === 'NotAllowedError' || (e as DOMException)?.name === 'SecurityError' ? 'denied' : 'failed')
    return null
  }
  const type = pickRecorderType(typeof MediaRecorder.isTypeSupported === 'function' ? (m) => MediaRecorder.isTypeSupported(m) : undefined)
  let rec: MediaRecorder
  try {
    rec = type ? new MediaRecorder(stream, { mimeType: type }) : new MediaRecorder(stream)
  } catch {
    for (const tr of stream.getTracks()) tr.stop()
    h.onError('failed')
    return null
  }
  const chunks: Blob[] = []
  let cancelled = false
  const stopLevel = h.onLevel ? watchLevel(stream, h.onLevel) : () => {}
  const release = () => {
    clearTimeout(limit)
    stopLevel()
    for (const tr of stream.getTracks()) tr.stop()
  }
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data)
  rec.onerror = () => {
    release()
    if (!cancelled) h.onError('failed')
  }
  rec.onstop = () => {
    release()
    if (cancelled) return
    const blob = new Blob(chunks, { type: rec.mimeType || type })
    if (blob.size < 1000) return h.onError('nothing')
    toAiAudio(blob).then(h.onDone, () => h.onError('failed'))
  }
  const limit = setTimeout(() => rec.state !== 'inactive' && rec.stop(), MAX_RECORD_MS)
  rec.start()
  return {
    stop: () => rec.state !== 'inactive' && rec.stop(),
    cancel: () => {
      cancelled = true
      if (rec.state !== 'inactive') rec.stop()
      else release()
    },
  }
}
