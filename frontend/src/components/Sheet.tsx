import { useEffect, type ReactNode } from 'react'
import { IconClose } from './icons'

/** Bottom sheet modal. `full` keeps a fixed height so lists don't jump under the finger; `auto` hugs content. */
export function Sheet({ open, onClose, title, children, footer, size = 'full', right }: {
  open: boolean
  onClose(): void
  title: ReactNode
  children: ReactNode
  footer?: ReactNode
  size?: 'full' | 'auto'
  right?: ReactNode
}) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = overflow
    }
  }, [open, onClose])

  if (!open) return null
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center sm:items-center" role="dialog" aria-modal="true">
      {/* biome-ignore lint/a11y/noStaticElementInteractions lint/a11y/useKeyWithClickEvents: backdrop tap; keyboard users have Escape and the close button */}
      <div className="absolute inset-0 bg-black/60" onClick={onClose} />
      <div
        className={`pb-safe relative flex w-full max-w-xl flex-col rounded-t-3xl bg-surface sm:rounded-3xl ${
          size === 'full' ? 'h-[88dvh] sm:h-[80dvh]' : 'max-h-[88dvh]'
        }`}
      >
        <div className="mx-auto mt-2 h-1 w-10 rounded-full bg-surface-3" />
        <div className="flex items-center gap-2 border-b border-line px-3 py-2.5">
          <button onClick={onClose} className="rounded-full p-1.5 text-text active:bg-surface-2" aria-label="Close">
            <IconClose />
          </button>
          <div className="min-w-0 flex-1 text-center text-lg font-semibold">{title}</div>
          <div className="min-w-[34px]">{right}</div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
        {footer && <div className="border-t border-line">{footer}</div>}
      </div>
    </div>
  )
}
