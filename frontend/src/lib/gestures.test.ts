import { describe, expect, it } from 'vitest'
import { lockAxis, swipeAction, swipeOffset } from './gestures'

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

  it('follows the finger, then resists', () => {
    expect(swipeOffset(-50, 300)).toBe(-50)
    expect(swipeOffset(235, 300)).toBe(135 + 25)
  })
})
