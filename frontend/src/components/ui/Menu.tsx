import { type ComponentType, type SVGProps, useState } from 'react'
import { IconMoreH } from '../icons'
import { Sheet } from '../Sheet'
import { IconButton } from './IconButton'
import { ListRow } from './ListRow'

export type MenuItem = { Icon?: ComponentType<SVGProps<SVGSVGElement>>; label: string; onClick(): void }

/** "⋯" button that opens a small sheet of actions, one row per action (4.4 Sheets). */
export function Menu({ label, items, on = 'surface' }: { label: string; items: MenuItem[]; on?: 'surface' | 'bg' }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <IconButton label={label} onClick={() => setOpen(true)} on={on} aria-haspopup="menu" aria-expanded={open}>
        <IconMoreH width={20} height={20} />
      </IconButton>
      <Sheet open={open} onClose={() => setOpen(false)} title={label} size="auto">
        <div className="divide-y divide-line py-2">
          {items.map((it) => (
            <ListRow
              key={it.label}
              Icon={it.Icon}
              title={it.label}
              chevron={false}
              onClick={() => {
                setOpen(false)
                it.onClick()
              }}
            />
          ))}
        </div>
      </Sheet>
    </>
  )
}
