import { describe, expect, it } from 'vitest'

/**
 * A Capacitor plugin object returned from an async function (or a .then callback) is treated as a thenable:
 * awaiting it calls the plugin's non-existent `then()` and rejects with "X.then() is not implemented on android".
 * That broke Health Connect and reminders in the app (2026-11-06). Return the module, not the plugin.
 */
const sources = import.meta.glob(['../**/*.{ts,tsx}', '!../**/*.test.ts'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>

describe('Capacitor plugin objects', () => {
  it('are never returned from an async function or a .then() callback', () => {
    const bad = Object.entries(sources).flatMap(([file, src]) =>
      [...src.matchAll(/async\s*\([^)]*\)\s*=>\s*\(await import\('@[^']+'\)\)\.[A-Z]\w*\s*(?:$|\n|;)|\.then\(\(\w+\)\s*=>\s*\w+\.[A-Z]\w*\)/gm)].map(
        (m) => `${file}: ${m[0].trim()}`,
      ),
    )
    expect(bad).toEqual([])
  })
})
