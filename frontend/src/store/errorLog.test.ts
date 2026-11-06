import 'fake-indexeddb/auto'
import { get, set } from 'idb-keyval'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { clearErrorLog, ERROR_LOG_KEY, installErrorLog, loadErrorLog, recordError, useErrorLog } from './errorLog'

beforeEach(async () => {
  await clearErrorLog()
})

describe('error log store', () => {
  it('records, persists and clears', async () => {
    recordError('error', new Error('boom'), '/test')
    expect(useErrorLog.getState().entries).toHaveLength(1)
    await vi.waitFor(async () => expect(await get(ERROR_LOG_KEY)).toHaveLength(1))
    await clearErrorLog()
    expect(useErrorLog.getState().entries).toEqual([])
    expect(await get(ERROR_LOG_KEY)).toBeUndefined()
  })

  it('loading keeps errors that happened before the stored log was read', async () => {
    await set(ERROR_LOG_KEY, [{ at: 1, kind: 'error', message: 'old', count: 1 }])
    useErrorLog.setState({ entries: [{ at: 2, kind: 'render', message: 'new', count: 1 }] })
    await loadErrorLog()
    expect(useErrorLog.getState().entries.map((e) => e.message)).toEqual(['old', 'new'])
  })

  it('captures uncaught errors and rejections from the window', () => {
    const listeners: Record<string, (e: unknown) => void> = {}
    const win = {
      addEventListener: (t: string, fn: (e: unknown) => void) => {
        listeners[t] = fn
      },
      removeEventListener: vi.fn(),
    }
    const uninstall = installErrorLog(win as never)
    listeners.error({ error: new RangeError('bad'), message: 'bad' })
    listeners.unhandledrejection({ reason: 'offline' })
    expect(useErrorLog.getState().entries.map((e) => [e.kind, e.message])).toEqual([
      ['error', 'RangeError: bad'],
      ['unhandledrejection', 'offline'],
    ])
    uninstall()
    expect(win.removeEventListener).toHaveBeenCalledTimes(2)
  })
})
