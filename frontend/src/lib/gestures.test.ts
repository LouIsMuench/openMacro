import { describe, expect, it } from 'vitest'
import { lockAxis, swipeAction, swipeOffset, swipeRelease } from './gestures'

describe('swipe gestures', () => {
  it('locks the axis only after a clear movement', () => {
    expect(lockAxis(4, 3)).toBeNull()
    expect(lockAxis(20, 5)).toBe('x')
    expect(lockAxis(-20, 5)).toBe('x')
    expect(lockAxis(12, 10)).toBe('y') // diagonal → treat as scrolling
    expect(lockAxis(2, 30)).toBe('y')
  })

  it('needs about a third of the card width (72–120 px) to act', () => {
    expect(swipeAction(-100, 300)).toBe('delete')
    expect(swipeAction(100, 300)).toBe('copy')
    expect(swipeAction(-80, 300)).toBeNull()
    expect(swipeAction(-80, 200)).toBe('delete') // min threshold 72 px
    expect(swipeAction(-119, 1000)).toBeNull() // max threshold 120 px
  })

  it('follows the finger, then rubber-bands', () => {
    expect(swipeOffset(-50, 300)).toBe(-50)
    const far = swipeOffset(300, 300)
    expect(far).toBeGreaterThan(135)
    expect(far).toBeLessThan(300)
    expect(swipeOffset(-300, 300)).toBeCloseTo(-far, 6)
  })

  it('decides by momentum and direction at release', () => {
    expect(swipeRelease(-60, 0, 300)).toBeNull() // short, slow → back
    expect(swipeRelease(-60, -900, 300)).toBe('delete') // short but flicked
    expect(swipeRelease(-110, 800, 300)).toBeNull() // far out, but flicked back
    expect(swipeRelease(110, 0, 300)).toBe('copy')
  })
})

describe('day swipe', () => {
  it('clear horizontal swipes change the day, vertical scrolling and short moves do not', async () => {
    const { daySwipe } = await import('./gestures')
    expect(daySwipe(-120, 10)).toBe(1)
    expect(daySwipe(120, -20)).toBe(-1)
    expect(daySwipe(-50, 0)).toBe(0)
    expect(daySwipe(-100, 90)).toBe(0)
  })
})
