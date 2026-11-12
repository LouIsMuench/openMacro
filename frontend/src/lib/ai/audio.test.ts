import { describe, expect, it } from 'vitest'
import { bytesToBase64, encodeWav, formatOfMime, pickRecorderType, resample, toMono } from './audio'

describe('audio', () => {
  it('picks the first supported recorder type; none known → browser default', () => {
    expect(pickRecorderType((m) => m === 'audio/webm;codecs=opus' || m === 'audio/mp4')).toBe('audio/webm;codecs=opus')
    expect(pickRecorderType((m) => m === 'audio/mp4')).toBe('audio/mp4')
    expect(pickRecorderType((m) => m.startsWith('audio/ogg'))).toBe('audio/ogg;codecs=opus')
    expect(pickRecorderType(() => false)).toBe('')
    expect(pickRecorderType(undefined)).toBe('')
  })

  it('maps MIME types to the input_audio format', () => {
    expect(formatOfMime('audio/webm;codecs=opus')).toBe('webm')
    expect(formatOfMime('audio/ogg; codecs=opus')).toBe('ogg')
    expect(formatOfMime('audio/mp4')).toBe('m4a')
    expect(formatOfMime('AUDIO/X-WAV')).toBe('wav')
    expect(formatOfMime('audio/mpeg')).toBe('mp3')
    expect(formatOfMime('video/webm')).toBeNull()
    expect(formatOfMime('')).toBeNull()
  })

  it('mono mix and resampling', () => {
    expect(Array.from(toMono([new Float32Array([1, 0]), new Float32Array([0, 1])]))).toEqual([0.5, 0.5])
    const down = resample(new Float32Array([0, 1, 0, 1, 0, 1, 0, 1]), 48000, 16000)
    expect(down.length).toBe(3)
    const same = new Float32Array([0.1, 0.2])
    expect(resample(same, 16000, 16000)).toBe(same)
  })

  it('WAV header and samples', () => {
    const wav = encodeWav(new Float32Array([0, 1, -1, 2]), 16000)
    const v = new DataView(wav.buffer)
    expect(String.fromCharCode(...wav.subarray(0, 4))).toBe('RIFF')
    expect(String.fromCharCode(...wav.subarray(8, 12))).toBe('WAVE')
    expect(v.getUint32(24, true)).toBe(16000)
    expect(v.getUint16(22, true)).toBe(1)
    expect(v.getUint32(40, true)).toBe(8)
    expect(wav.length).toBe(44 + 8)
    expect(v.getInt16(46, true)).toBe(0x7fff)
    expect(v.getInt16(48, true)).toBe(-0x8000)
    expect(v.getInt16(50, true)).toBe(0x7fff) // clipped
  })

  it('base64 of a long array', () => {
    const big = new Uint8Array(100_000).fill(65)
    expect(atob(bytesToBase64(big))).toBe('A'.repeat(100_000))
  })
})
