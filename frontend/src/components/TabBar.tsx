import type { ComponentType, SVGProps } from 'react'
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
  const openSheet = useUI((s) => s.openSheet)

  const tab = ({ view: v, label, Icon, Active }: Tab) => {
    const active = view === v
    return (
      <button
        key={v}
        onClick={() => setView(v)}
        aria-current={active ? 'page' : undefined}
        className={`pressable flex h-full flex-1 p-1 text-micro ${active ? 'font-semibold text-highlight' : 'text-muted'}`}
      >
        <span className={`flex h-full w-full flex-col items-center justify-center gap-0.5 rounded-full ${active ? 'bg-surface-2' : ''}`}>
          {active ? <Active width={22} height={22} /> : <Icon width={22} height={22} />}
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
          onClick={() => openSheet('shortcuts')}
          className="pressable pointer-events-auto grid h-[var(--dock-height)] w-[var(--dock-height)] shrink-0 place-items-center rounded-full bg-accent text-on-accent"
          aria-label={t('Log')}
        >
          <IconPlus width={26} height={26} strokeWidth={2.2} />
        </button>
      </div>
    </nav>
  )
}
