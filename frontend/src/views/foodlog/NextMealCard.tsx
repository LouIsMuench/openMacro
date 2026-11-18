import { useState } from 'react'
import { logUsualItems, usualCardItems, useUsualMeal, type UsualItem } from '../../store/usualMeal'
import { IconClose, IconPlus } from '../../components/icons'
import { IconButton } from '../../components/ui/IconButton'
import { hourToTime } from '../../lib/foodLog'
import { eu, fmtE } from '../../lib/format'
import type { ISODate } from '../../lib/types'
import { useUI } from '../../store/useUI'
import { t } from '../../i18n'

interface Snapshot {
  key: string
  hour: number
  items: UsualItem[]
  done: string[]
}

/**
 * "Now · usual at this time": the usual foods as one list, each with "+". "Log all" logs what is still open in one
 * go. The card is frozen when it appears and stays until everything is logged or it is hidden — logging one item
 * does not make it disappear (the live suggestion would, because the hour then has entries). `primary: false` when the
 * page already has its main button (the empty day's "Log food").
 */
export function NextMealCard({ date, hour, primary = true }: { date: ISODate; hour: number; primary?: boolean }) {
  const meal = useUsualMeal(date, [hour])
  const dismissed = useUI((s) => s.nextMealDismissed === `${date}-${hour}`)
  const key = `${date}-${hour}`
  const [snap, setSnap] = useState<Snapshot | null>(null)
  if (meal && snap?.key !== key) setSnap({ key, hour: meal.hour, items: usualCardItems(meal, date), done: [] })
  const card = snap?.key === key ? snap : null
  if (!card || dismissed) return null
  const open = card.items.filter((i) => !card.done.includes(i.key))
  if (!open.length) return null
  const time = hourToTime(card.hour)
  const mark = (keys: string[]) => setSnap((c) => (c ? { ...c, done: [...c.done, ...keys] } : c))
  const unmark = (keys: string[]) => setSnap((c) => (c ? { ...c, done: c.done.filter((k) => !keys.includes(k)) } : c))
  const hide = () => {
    const { set, showToast } = useUI.getState()
    const before = useUI.getState().nextMealDismissed
    set({ nextMealDismissed: key })
    showToast(t('Hidden for {time}', { time }), { label: t('Undo'), run: () => useUI.getState().set({ nextMealDismissed: before }) })
  }
  return (
    <section className="mx-4 mb-3 mt-1 rounded-card bg-surface p-4" aria-label={t('Usual at this time')} data-testid="next-meal">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-micro font-semibold uppercase tracking-wide text-muted">{t('Now {time} · usual at this time', { time })}</h2>
        <IconButton label={t('Hide for now')} onClick={hide} className="-my-2 -mr-2 !bg-transparent">
          <IconClose width={20} height={20} />
        </IconButton>
      </div>
      <ul className="mt-1 divide-y divide-line">
        {open.map((i) => (
          <li key={i.key} className="flex min-h-14 items-center gap-2">
            <span className="min-w-0 flex-1">
              <span className="block truncate text-body">{i.name}</span>
              <span className="block truncate text-label text-muted tabular-nums">
                {[i.amount, i.kcal != null ? `${fmtE(i.kcal)} ${eu()}` : ''].filter(Boolean).join(' · ')}
              </span>
            </span>
            <IconButton
              label={t('Log {name} at {time}', { name: i.name, time })}
              onClick={() => {
                logUsualItems([i], card.hour, () => unmark([i.key]))
                mark([i.key])
              }}
            >
              <IconPlus width={20} height={20} />
            </IconButton>
          </li>
        ))}
      </ul>
      <button
        className={`btn mt-3 w-full ${primary ? 'btn-primary' : ''}`}
        onClick={() => {
          logUsualItems(open, card.hour, () => unmark(open.map((i) => i.key)))
          mark(open.map((i) => i.key))
        }}
      >
        {t('Log all · {time}', { time })}
      </button>
    </section>
  )
}
