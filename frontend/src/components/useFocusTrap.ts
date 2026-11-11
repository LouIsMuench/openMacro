import { type RefObject, useEffect } from 'react'

const FOCUSABLE = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
  '[contenteditable="true"]',
].join(',')

/** Elements Tab can reach inside `root`, in document order (hidden and inert ones left out). */
export function focusables(root: HTMLElement): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => !el.closest('[inert]') && el.getClientRects().length > 0)
}

/** Open traps, innermost last: only the top one handles Tab (a confirm sheet over a sheet). */
const stack: HTMLElement[] = []

/**
 * Keeps keyboard focus inside a dialog while `active`: on activation it remembers the focused element and moves
 * focus to the first `[data-autofocus]` element (else the container, which needs `tabIndex={-1}`); Tab and
 * Shift+Tab wrap around inside; on deactivation focus returns to the remembered element if it is still in the page.
 */
export function useFocusTrap(ref: RefObject<HTMLElement | null>, active: boolean) {
  useEffect(() => {
    const root = ref.current
    if (!active || !root) return
    const before = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const first = root.querySelector<HTMLElement>('[data-autofocus]')
    if (!root.contains(document.activeElement)) (first ?? root).focus({ preventScroll: true })

    stack.push(root)
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Tab' || stack.at(-1) !== root) return
      const items = focusables(root)
      if (!items.length) {
        e.preventDefault()
        root.focus({ preventScroll: true })
        return
      }
      const head = items[0]
      const tail = items[items.length - 1]
      const current = document.activeElement
      if (e.shiftKey && (current === head || current === root || !root.contains(current))) {
        e.preventDefault()
        tail.focus()
      } else if (!e.shiftKey && (current === tail || !root.contains(current))) {
        e.preventDefault()
        head.focus()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      stack.splice(stack.lastIndexOf(root), 1)
      if (before?.isConnected && (root.contains(document.activeElement) || document.activeElement === document.body)) before.focus({ preventScroll: true })
    }
  }, [ref, active])
}
