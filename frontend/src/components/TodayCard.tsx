import type { ReactNode } from 'react'
import { t, tn } from '../i18n'
import { todayISO } from '../lib/dates'
import { hourToTime } from '../lib/foodLog'
import { eu, fmtE, formatDayLabel, fmtW } from '../lib/format'
import { daysUntilCheckIn } from '../lib/insights'
import { actionKey, dismissActions, nextActions, visibleActions, type NextAction } from '../lib/nextActions'
import { logUsualMeal, mealTitle, openUsualMeal, useUsualMeal } from '../store/usualMeal'
import { useStore } from '../store/useStore'
import { backupReminder, snoozeUntil } from '../lib/backup'
import { exportBackupFile } from '../store/backup'
import { runReported } from '../store/errorLog'
import { useUI } from '../store/useUI'
import { useCurrentHour } from '../store/clock'
import { IconCalendar, IconCheck, IconClose, IconPlus, IconScale, IconUpload } from './icons'
import { useSwipe } from './useSwipe'

/**
 * One "Up next" line: × ticks it off for today, a swipe in either direction does the same.
 */
function Row({
  icon,
  title,
  sub,
  action,
  onDismiss,
  onOpen,
  openLabel,
}: {
  icon: ReactNode
  title: string
  sub: string
  action?: ReactNode
  onDismiss(): void
  /** Tapping the row itself (icon and text) opens this. */
  onOpen?(): void
  openLabel?: string
}) {
  const swipe = useSwipe(() => onDismiss(), true)
  return (
    <div className="relative overflow-hidden">
      {swipe.direction && (
        <div
          aria-hidden
          className={`absolute inset-0 flex items-center bg-surface-3 px-5 text-body font-medium ${swipe.direction === 'left' ? 'justify-end' : 'justify-start'}`}
        >
          <span className="flex items-center gap-2">
            <IconCheck width={20} height={20} />
            {t('Done')}
          </span>
        </div>
      )}
      <div ref={swipe.ref} {...swipe.handlers} className="relative flex touch-pan-y select-none items-center gap-3 bg-surface py-3 pl-4 pr-2">
        {(() => {
          const content = (
            <>
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-surface-2 text-body font-bold">{icon}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-body font-semibold">{title}</span>
                <span className="block truncate text-label text-muted">{sub}</span>
              </span>
            </>
          )
          return onOpen ? (
            <button className="pressable flex min-w-0 flex-1 items-center gap-3 text-left" onClick={onOpen} aria-label={openLabel}>
              {content}
            </button>
          ) : (
            <div className="flex min-w-0 flex-1 items-center gap-3">{content}</div>
          )
        })()}
        {action}
        <button
          className="hit-44 grid h-8 w-8 shrink-0 place-items-center rounded-full text-muted"
          aria-label={t('Hide for today: {name}', { name: title })}
          onClick={onDismiss}
        >
          <IconClose width={16} height={16} />
        </button>
      </div>
    </div>
  )
}

/** Hides "Up next" lines for today, with Undo. */
function dismiss(keys: string[], today: string, text: string) {
  const { settings, updateSettings } = useStore.getState()
  const before = settings.dismissedActions
  updateSettings({ dismissedActions: dismissActions(before, today, keys) })
  useUI.getState().showToast(text, { label: t('Undo'), run: () => useStore.getState().updateSettings({ dismissedActions: before }) })
}

/** "Up next": weigh in, the usual meal, the check-in — each one tap. */
export function NextActions() {
  const today = todayISO()
  const days = useStore((s) => s.days)
  const stored = useStore((s) => s.targets)
  const now = useCurrentHour()
  const meal = useUsualMeal(
    today,
    [now, now + 1, now + 2].filter((h) => h <= 23),
  )
  const dismissed = useStore((s) => s.settings.dismissedActions)
  const initialized = useStore((s) => s.initialized)
  const source = useStore((s) => s.source)
  const startDate = useStore((s) => s.startDate)
  const settings = useStore((s) => s.settings)
  // The backup nudge lives here, in one place only ([O-01]).
  const backup = backupReminder({ initialized, source, startDate, settings }, Date.now(), today)
  const all = nextActions({
    days,
    today,
    meal,
    checkInDaysLeft: stored ? daysUntilCheckIn(stored.setOn, today, settings.checkInWeekday) : null,
    backup,
    startDate,
  })
  const actions = visibleActions(all, dismissed, today)
  if (!actions.length) return null
  const { openWeight, openSheet } = useUI.getState()
  const hide = (a: NextAction) => dismiss([actionKey(a)], today, t('Hidden for today'))
  // One primary button on the screen: only the first line with a main action gets the accent fill.
  const primary = actions.find((a) => a.kind === 'weigh' || (a.kind === 'checkin' && a.daysLeft === 0))?.kind
  const btn = (kind: NextAction['kind']) => `btn min-h-11 !px-4 !py-2.5 text-body ${primary === kind ? 'btn-primary' : ''}`
  return (
    <>
      <div className="mx-1 mb-2 mt-6 flex items-center justify-between">
        <h2 className="text-section font-semibold">{t('Up next')}</h2>
        <button
          className="hit-44 flex items-center gap-1 rounded-full bg-surface px-3 py-1.5 text-label text-muted"
          title={t('Mark all as done')}
          onClick={() => dismiss(actions.map(actionKey), today, t('All done for today'))}
        >
          <IconClose width={16} height={16} />
          {t('All done')}
        </button>
      </div>
      <section className="divide-y divide-line overflow-hidden rounded-card bg-surface" data-testid="next-actions">
        {actions.map((a) => {
          if (a.kind === 'backup')
            return (
              <Row
                key="backup"
                onDismiss={() => {
                  // "Later": hidden for today and snoozed like the old reminder card.
                  useStore.getState().updateSettings({ backupReminderSnoozedUntil: snoozeUntil(Date.now()) })
                  hide(a)
                }}
                icon={<IconUpload width={20} height={20} />}
                title={t('Back up your data')}
                sub={a.daysSince == null ? t('Not backed up yet') : tn(a.daysSince, 'Last backup {n} day ago', 'Last backup {n} days ago')}
                action={
                  <button className="btn !px-4" onClick={() => runReported(exportBackupFile(), t('Backup failed'))}>
                    {t('Back up')}
                  </button>
                }
              />
            )
          if (a.kind === 'weigh')
            return (
              <Row
                key="weigh"
                onDismiss={() => hide(a)}
                icon={<IconScale width={20} height={20} />}
                title={t('Not weighed in today')}
                sub={a.last ? t('Last {kg} {wu} · {day}', { kg: fmtW(a.last.kg), day: formatDayLabel(a.last.date, today) }) : ''}
                action={
                  <button className={btn('weigh')} onClick={() => openWeight()}>
                    {t('Log weight')}
                  </button>
                }
              />
            )
          if (a.kind === 'meal')
            return (
              <Row
                key="meal"
                onDismiss={() => hide(a)}
                icon={<span className="text-label tabular-nums">{hourToTime(a.meal.hour).slice(0, 2)}</span>}
                title={t('As usual at {time}', { time: hourToTime(a.meal.hour) })}
                sub={`${mealTitle(a.meal)} · ${fmtE(a.meal.totals.calories)} ${eu()}`}
                onOpen={() => openUsualMeal(a.meal, today)}
                openLabel={t('Adjust {name} before logging', { name: mealTitle(a.meal) })}
                action={
                  <button
                    className="hit-44 grid h-10 w-10 shrink-0 place-items-center rounded-full bg-surface-2"
                    aria-label={t('Log {name} at {time}', { name: mealTitle(a.meal), time: hourToTime(a.meal.hour) })}
                    onClick={() => logUsualMeal(a.meal, today)}
                  >
                    <IconPlus width={20} height={20} />
                  </button>
                }
              />
            )
          return (
            <Row
              key="checkin"
              onDismiss={() => hide(a)}
              icon={a.daysLeft > 0 ? String(a.daysLeft) : <IconCalendar width={20} height={20} />}
              title={a.daysLeft > 0 ? tn(a.daysLeft, 'Check-in in {n} day', 'Check-in in {n} days') : t('Check-in is due')}
              sub={t('{n} of 7 days logged', { n: a.logged })}
              action={
                a.daysLeft === 0 ? (
                  <button className={btn('checkin')} onClick={() => openSheet('checkin')}>
                    {t('Check in')}
                  </button>
                ) : undefined
              }
            />
          )
        })}
      </section>
    </>
  )
}
