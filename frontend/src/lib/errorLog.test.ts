import { describe, expect, it } from 'vitest'
import { appendError, formatErrorLog, MAX_ERRORS, toErrorEntry } from './errorLog'

describe('local error log', () => {
  it('normalizes thrown values', () => {
    const e = toErrorEntry('error', new TypeError('x is undefined'), 1, '/#foodlog')
    expect(e).toMatchObject({ kind: 'error', message: 'TypeError: x is undefined', where: '/#foodlog', count: 1 })
    expect(e.stack).toContain('x is undefined')
    expect(toErrorEntry('unhandledrejection', 'offline', 2).message).toBe('offline')
    expect(toErrorEntry('unhandledrejection', { code: 503 }, 3).message).toBe('{"code":503}')
    expect(toErrorEntry('unhandledrejection', undefined, 4).message).toBe('undefined')
    const circular: Record<string, unknown> = {}
    circular.self = circular
    expect(toErrorEntry('error', circular, 5).message).toBe('[object Object]')
    expect(toErrorEntry('error', 'x'.repeat(2000), 6).message).toHaveLength(500)
  })

  it('collapses identical repeats and keeps only the newest entries', () => {
    let log = appendError([], toErrorEntry('error', 'boom', 1))
    log = appendError(log, toErrorEntry('error', 'boom', 2))
    log = appendError(log, toErrorEntry('render', 'boom', 3))
    expect(log.map((e) => [e.kind, e.count, e.at])).toEqual([
      ['error', 2, 2],
      ['render', 1, 3],
    ])

    for (let i = 0; i < 60; i++) log = appendError(log, toErrorEntry('error', `e${i}`, 10 + i))
    expect(log).toHaveLength(MAX_ERRORS)
    expect(log.at(-1)!.message).toBe('e59')
  })

  it('formats a copyable report, newest first', () => {
    const log = [toErrorEntry('error', 'first', Date.UTC(2026, 10, 5, 8)), { ...toErrorEntry('render', 'second', Date.UTC(2026, 10, 5, 9)), count: 3 }]
    const text = formatErrorLog(log, { now: Date.UTC(2026, 10, 5, 10), userAgent: 'TestBrowser' })
    expect(text).toContain('Browser: TestBrowser')
    expect(text).toContain('2 entries')
    expect(text.indexOf('second')).toBeLessThan(text.indexOf('first'))
    expect(text).toContain('render ×3')
  })
})
