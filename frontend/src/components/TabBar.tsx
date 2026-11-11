import { useRef, type ComponentType, type SVGProps } from 'react'
import { t, type TKey } from '../i18n'
import { useUI, type View } from '../store/useUI'
import {
  IconDashboard,
  IconDashboardFilled,
  IconFoodLog,
  IconFoodLogFilled,
  IconMore,
  IconMoreFilled,
  IconPlus,
  IconStrategy,
  IconStrategyFilled,
} from './icons'
import { haptic } from './motion'

type IconC = ComponentType<SVGProps<SVGSVGElement>>
/** Outlined icon, and the filled one for the active tab. */
type Tab = { view: View; label: TKey; Icon: IconC; Active: IconC }
const TABS: Tab[] = [
  { view: 'dashboard', label: 'Overview', Icon: IconDashboard, Active: IconDashboardFilled },
  { view: 'foodlog', label: 'Journal', Icon: IconFoodLog, Active: IconFoodLogFilled },
  { view: 'strategy', label: 'Plan', Icon: IconStrategy, Active: IconStrategyFilled },
  { view: 'more', label: 'More', Icon: IconMore, Active: IconMoreFilled },
]

/**
 * Floating dock: a capsule with the four destinations and, beside it, the round + button. Both sit above the
 * bottom safe area; pages keep `pb-dock` free so nothing ends up underneath.
 */
export function TabBar() {
  const view = useUI((s) => s.view)
  const setView = useUI((s) => s.setView)
  const { logFood, openSheet } = useUI.getState()
  // A kept plate shows as a count on "+" while the logger is closed ([T-06]).
  const plateCount = useUI((s) => (s.drawerHour == null ? s.plate.length : 0))
  // Long press (500 ms) on "+" opens the quick actions; the click that follows the release is swallowed.
  const timer = useRef<number | null>(null)
  const longPressed = useRef(false)
  const cancel = () => {
    if (timer.current != null) clearTimeout(timer.current)
    timer.current = null
  }
  const quickActions = () => {
    haptic()
    openSheet('quickActions')
  }

  const tab = ({ view: v, label, Icon, Active }: Tab) => {
    const active = view === v
    return (
      <button
        key={v}
        onClick={() => setView(v)}
        aria-current={active ? 'page' : undefined}
        className={`pressable flex h-full flex-1 p-1 text-micro ${active ? 'font-semibold text-accent' : 'text-muted'}`}
      >
        <span className={`flex h-full w-full flex-col items-center justify-center gap-0.5 rounded-full ${active ? 'bg-surface-2' : ''}`}>
          {active ? <Active width={24} height={24} /> : <Icon width={24} height={24} />}
          {t(label)}
        </span>
      </button>
    )
  }

  return (
    <nav className="pointer-events-none bottom-dock-edge fixed inset-x-4 z-30">
      <div className="mx-auto flex max-w-xl items-center gap-3">
        <div className="material-thick material-edge-top pointer-events-auto flex h-[var(--dock-height)] flex-1 items-center rounded-full">{TABS.map(tab)}</div>
        <button
          onPointerDown={() => {
            longPressed.current = false
            cancel()
            timer.current = window.setTimeout(() => {
              timer.current = null
              longPressed.current = true
              quickActions()
            }, 500)
          }}
          onPointerUp={cancel}
          onPointerLeave={cancel}
          onPointerCancel={cancel}
          onContextMenu={(e) => {
            // Keyboard (context-menu key / Shift+F10) opens the same quick actions; a touch long press already did.
            // On touch it can fire before our timer: open once and still swallow the click after the release.
            e.preventDefault()
            const pressing = timer.current != null || longPressed.current
            cancel()
            if (!longPressed.current) quickActions()
            longPressed.current = pressing
          }}
          onKeyDown={(e) => {
            if (e.key === 'F10' && e.shiftKey) {
              e.preventDefault()
              quickActions()
            }
          }}
          onClick={() => {
            if (longPressed.current) {
              longPressed.current = false
              return
            }
            logFood()
          }}
          aria-haspopup="menu"
          className="pressable pointer-events-auto relative grid h-[var(--dock-height)] w-[var(--dock-height)] shrink-0 place-items-center rounded-full bg-accent text-on-accent [-webkit-touch-callout:none] select-none"
          aria-label={plateCount ? t('Log food, plate: {n}', { n: plateCount }) : t('Log food')}
        >
          <IconPlus width={26} height={26} strokeWidth={2.2} />
          {plateCount > 0 && (
            <span
              aria-hidden
              className="absolute right-0.5 top-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-text px-1 text-micro font-semibold tabular-nums text-bg"
            >
              {plateCount}
            </span>
          )}
        </button>
      </div>
    </nav>
  )
}
