/**
 * Page scroll lock shared by every open sheet. Counted, not saved-and-restored per sheet: with two sheets open
 * (the logger and "Where to?" over it) closing them in the other order used to restore "hidden" and leave the page
 * unable to scroll. The page scrolls again once the last lock is released.
 */
let locks = 0

export function lockScroll(): () => void {
  if (locks++ === 0) document.body.style.overflow = 'hidden'
  let released = false
  return () => {
    if (released) return
    released = true
    if (--locks === 0) document.body.style.overflow = ''
  }
}
