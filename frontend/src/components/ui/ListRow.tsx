import type { ComponentType, ReactNode, SVGProps } from 'react'
import { IconChevron } from '../icons'

type Icon = ComponentType<SVGProps<SVGSVGElement>>

/**
 * One tappable row (4.4 "Listenzeilen"): optional icon in a circle, title + subtitle, value on the right, chevron.
 * The whole row is the target. Rows inside a card are separated by the container (`divide-y divide-line`).
 */
export function ListRow({
  Icon,
  title,
  subtitle,
  value,
  onClick,
  chevron = true,
}: {
  Icon?: Icon
  title: ReactNode
  subtitle?: ReactNode
  value?: ReactNode
  onClick(): void
  chevron?: boolean
}) {
  return (
    <button type="button" onClick={onClick} className="flex min-h-14 w-full items-center gap-4 px-4 py-3 text-left active:bg-surface-2">
      {Icon && (
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-surface-2">
          <Icon width={20} height={20} />
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block text-body">{title}</span>
        {subtitle != null && <span className="block text-label text-muted">{subtitle}</span>}
      </span>
      {value != null && <span className="shrink-0 text-label text-muted tabular-nums">{value}</span>}
      {chevron && <IconChevron width={20} height={20} className="shrink-0 text-muted" />}
    </button>
  )
}
