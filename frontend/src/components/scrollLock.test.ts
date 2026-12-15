import { beforeAll, describe, expect, it } from 'vitest'
import { lockScroll } from './scrollLock'

const body = { style: { overflow: '' } }
beforeAll(() => {
  ;(globalThis as unknown as { document: unknown }).document = { body }
})

describe('lockScroll', () => {
  it('keeps the page locked until the last sheet lets go, in any order', () => {
    const a = lockScroll()
    const b = lockScroll()
    expect(body.style.overflow).toBe('hidden')
    a() // the lower sheet closes first
    expect(body.style.overflow).toBe('hidden')
    b()
    expect(body.style.overflow).toBe('')
  })

  it('a second release of the same lock does nothing', () => {
    const a = lockScroll()
    const b = lockScroll()
    a()
    a()
    expect(body.style.overflow).toBe('hidden')
    b()
    expect(body.style.overflow).toBe('')
  })
})
