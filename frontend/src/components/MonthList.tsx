import { useState, type ReactNode } from 'react'
import { formatDate } from '../lib/format'
import type { ISODate } from '../lib/types'
import { t } from '../i18n'

/**
 * Long date-sorted lists (newest first) grouped under month headings, rendered in pages so years of
 * history stay fast. Used by the data managers and the daily lists of the detail pages.
 */
export function MonthList<T extends { date: ISODate }>({
  rows,
  render,
  empty,
  pageSize = 60,
}: {
  rows: T[]
  render(row: T): ReactNode
  empty?: string
  pageSize?: number
}) {
  const [limit, setLimit] = useState(pageSize)
  if (!rows.length) return empty ? <p className="mx-5 py-8 text-center text-label text-muted">{empty}</p> : null
  const groups: { month: string; items: T[] }[] = []
  for (const r of rows.slice(0, limit)) {
    const m = formatDate(r.date, 'month')
    if (groups.at(-1)?.month !== m) groups.push({ month: m, items: [] })
    groups.at(-1)!.items.push(r)
  }
  return (
    <div className="space-y-4">
      {groups.map((g) => (
        <div key={g.month}>
          <h3 className="mb-2 px-5 text-section font-semibold">{g.month}</h3>
          <div className="mx-4 divide-y divide-line rounded-card bg-surface">{g.items.map(render)}</div>
        </div>
      ))}
      {rows.length > limit && (
        <button className="btn mx-4 w-[calc(100%-2rem)]" onClick={() => setLimit((l) => l + pageSize * 2)}>
          {t('Show more ({n} left)', { n: rows.length - limit })}
        </button>
      )}
    </div>
  )
}
