import { describe, expect, it } from 'vitest'
import { storedForExport } from './storedExport'

describe('storedForExport (blocked screen)', () => {
  it('removes syncToken and serverUrl, keeps everything else', () => {
    const stored = {
      version: 999,
      state: { future: [1, 2], settings: { syncMode: 'server', serverUrl: 'https://pi.local/api', syncToken: 'secret', theme: 'dark' } },
    }
    expect(JSON.parse(storedForExport(JSON.stringify(stored)))).toEqual({
      version: 999,
      state: { future: [1, 2], settings: { syncMode: 'server', theme: 'dark' } },
    })
  })

  it('returns a value that does not parse unchanged', () => {
    expect(storedForExport('{"state": {"settings": {"syncToken": "x"')).toBe('{"state": {"settings": {"syncToken": "x"')
  })

  it('returns JSON without settings or without secrets unchanged', () => {
    for (const raw of ['[1,2]', 'null', '"text"', '{"state":{"settings":"x"}}', '{"version":1}', '{ "state": { "settings": { "theme": "dark" } } }'])
      expect(storedForExport(raw)).toBe(raw)
  })

  it('accepts a value that is not a string', () => {
    expect(JSON.parse(storedForExport({ state: { settings: { syncToken: 't', language: 'de' } } }))).toEqual({ state: { settings: { language: 'de' } } })
  })
})
