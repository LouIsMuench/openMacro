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
const LEFT: Tab[] = [
  { view: 'dashboard', label: 'Dashboard', Icon: IconDashboard, Active: IconDashboardFilled },
  { view: 'foodlog', label: 'Food Log', Icon: IconFoodLog, Active: IconFoodLogFilled },
]
const RIGHT: Tab[] = [
  { view: 'strategy', label: 'Strategy', Icon: IconStrategy, Active: IconStrategyFilled },
  { view: 'more', label: 'More', Icon: IconMore, Active: IconMoreFilled },
]

export function TabBar() {
  const view = useUI((s) => s.view)
  const setView = useUI((s) => s.setView)
  const openSheet = useUI((s) => s.openSheet)

  const tab = ({ view: v, label, Icon, Active }: Tab) => (
    <button
      key={v}
      onClick={() => setView(v)}
      aria-current={view === v ? 'page' : undefined}
      className={`pressable flex flex-1 flex-col items-center gap-0.5 pb-1.5 pt-2 text-[11px] ${view === v ? 'font-semibold text-text' : 'text-muted'}`}
    >
      {view === v ? <Active width={24} height={24} /> : <Icon width={24} height={24} />}
      {t(label)}
    </button>
  )

  return (
    <nav className="pb-safe material-thick material-edge-top fixed inset-x-0 bottom-0 z-30">
      <div className="mx-auto flex h-16 max-w-xl items-center">
        {LEFT.map(tab)}
        <div className="flex flex-1 justify-center">
          <button
            onClick={() => openSheet('shortcuts')}
            className="pressable grid h-[52px] w-[52px] place-items-center rounded-full bg-accent text-on-accent shadow-[0_6px_20px_rgb(0_0_0/0.45)]"
            aria-label={t('Log')}
          >
            <IconPlus width={28} height={28} strokeWidth={2.2} />
          </button>
        </div>
        {RIGHT.map(tab)}
      </div>
    </nav>
  )
}
