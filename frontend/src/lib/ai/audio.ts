/**
 * Spoken input for the "Speech" model (F1): format choice for the recorder and a small WAV encoder. Pure — the
 * recorder and the decoding live in platform/recorder.ts. The model gets `input_audio` { data, format }.
 */

/** Longest recording; the recorder stops by itself (a spoken meal list is a few seconds). */
export const MAX_RECORD_MS = 60_000
/** Sample rate sent to the model: speech needs no more, and the file stays small. */
export const SPEECH_RATE = 16_000

export type AudioFormat = 'wav' | 'mp3' | 'ogg' | 'webm' | 'm4a'

/** What MediaRecorder can produce, in the order we prefer (Chrome/Firefox: webm/ogg, Safari: mp4). */
export const RECORDER_TYPES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/ogg', 'audio/mp4'] as const

/** The first recorder type the browser supports, or '' to let it choose (undefined = no MediaRecorder type check). */
export function pickRecorderType(isSupported: ((type: string) => boolean) | undefined): string {
  if (!isSupported) return ''
  return RECORDER_TYPES.find((m) => isSupported(m)) ?? ''
}

/** `input_audio.format` for a MIME type (parameters like `;codecs=opus` are ignored); null = unknown. */
export function formatOfMime(mime: string): AudioFormat | null {
  const base = mime.split(';')[0].trim().toLowerCase()
  switch (base) {
    case 'audio/wav':
    case 'audio/x-wav':
    case 'audio/wave':
      return 'wav'
    case 'audio/mpeg':
    case 'audio/mp3':
      return 'mp3'
    case 'audio/ogg':
      return 'ogg'
    case 'audio/webm':
      return 'webm'
    case 'audio/mp4':
    case 'audio/m4a':
    case 'audio/x-m4a':
    case 'audio/aac':
      return 'm4a'
    default:
      return null
  }
}

/** Averages the channels into one. */
export function toMono(channels: readonly Float32Array[]): Float32Array {
  if (channels.length === 1) return channels[0]
  const n = channels[0]?.length ?? 0
  const out = new Float32Array(n)
  for (const c of channels) for (let i = 0; i < n; i++) out[i] += c[i] / channels.length
  return out
}

/** Linear-interpolation resampling to `to` Hz (returns the input when the rates match). */
export function resample(samples: Float32Array, from: number, to: number): Float32Array {
  if (from === to || samples.length === 0) return samples
  const n = Math.max(1, Math.round((samples.length * to) / from))
  const out = new Float32Array(n)
  const step = from / to
  for (let i = 0; i < n; i++) {
    const pos = i * step
    const i0 = Math.min(samples.length - 1, Math.floor(pos))
    const i1 = Math.min(samples.length - 1, i0 + 1)
    const f = pos - i0
    out[i] = samples[i0] * (1 - f) + samples[i1] * f
  }
  return out
}

/** 16-bit PCM mono WAV. */
export function encodeWav(samples: Float32Array, rate: number): Uint8Array {
  const out = new Uint8Array(44 + samples.length * 2)
  const v = new DataView(out.buffer)
  const str = (o: number, s: string) => {
    for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i))
  }
  str(0, 'RIFF')
  v.setUint32(4, 36 + samples.length * 2, true)
  str(8, 'WAVE')
  str(12, 'fmt ')
  v.setUint32(16, 16, true)
  v.setUint16(20, 1, true) // PCM
  v.setUint16(22, 1, true) // mono
  v.setUint32(24, rate, true)
  v.setUint32(28, rate * 2, true)
  v.setUint16(32, 2, true)
  v.setUint16(34, 16, true)
  str(36, 'data')
  v.setUint32(40, samples.length * 2, true)
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]))
    v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true)
  }
  return out
}

/** Bytes → base64 (in chunks, so a long recording does not overflow the call stack). */
export function bytesToBase64(bytes: Uint8Array): string {
  let bin = ''
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(bin)
}
