import { useRef, useState } from 'react'
import { t, type TKey } from '../i18n'
import { useStore } from '../store/useStore'
import { IconCalendar, IconFlame, IconMove, IconScale } from './icons'
import { useFocusTrap } from './useFocusTrap'

const CARDS: { Icon: typeof IconScale; title: TKey; text: TKey }[] = [
  {
    Icon: IconScale,
    title: 'Trend weight',
    text: 'Your scale weight jumps around with water, salt and food. openMacro smooths it into a trend weight – that is the number to watch. Weigh in most mornings.',
  },
  {
    Icon: IconFlame,
    title: 'Expenditure',
    text: 'From what you eat and how your trend weight moves, openMacro learns how much energy you really burn. It starts with an estimate and gets more accurate over the first weeks – log your food as completely as you can.',
  },
  {
    Icon: IconMove,
    title: 'Quick gestures',
    text: 'Swipe an entry left to delete it (with Undo) or right to copy it. Press and hold to drag it to another hour. Tap the round initial to select several entries at once.',
  },
  {
    Icon: IconCalendar,
    title: 'Weekly check-in',
    text: 'Once a week, the check-in turns your current expenditure and goal into new daily targets. No streaks, no red numbers – just data.',
  },
]

/** Three short cards after onboarding (shown once; `settings.introSeen` is false only for new users). */
export function Intro() {
  const show = useStore((s) => s.settings.introSeen === false)
  const [i, setI] = useState(0)
  const root = useRef<HTMLDivElement>(null)
  useFocusTrap(root, show)
  if (!show) return null
  const done = () => useStore.getState().updateSettings({ introSeen: true })
  const { Icon, title, text } = CARDS[i]
  return (
    <div
      ref={root}
      tabIndex={-1}
      className="pt-safe pb-safe fixed inset-0 z-[60] flex flex-col bg-bg outline-none"
      role="dialog"
      aria-modal="true"
      aria-label={t('Welcome to openMacro')}
    >
      <div className="flex justify-end px-4 pt-3">
        <button className="px-2 py-2 text-label text-muted" onClick={done}>
          {t('Skip')}
        </button>
      </div>
      <div className="mx-auto flex max-w-md flex-1 flex-col items-center justify-center px-8 text-center">
        <span className="mb-6 grid h-20 w-20 place-items-center rounded-full bg-surface-2">
          <Icon width={36} height={36} />
        </span>
        <h2 className="text-title font-bold tracking-tight">{t(title)}</h2>
        <p className="mt-3 text-body leading-relaxed text-muted">{t(text)}</p>
      </div>
      <div className="mx-auto flex w-full max-w-md flex-col items-center gap-5 px-6 pb-6">
        <div className="flex gap-2" aria-hidden>
          {CARDS.map((c, k) => (
            <span key={c.title} className={`h-2 w-2 rounded-full ${k === i ? 'bg-text' : 'bg-surface-3'}`} />
          ))}
        </div>
        <span className="sr-only">{t('Card {n} of {total}', { n: i + 1, total: CARDS.length })}</span>
        <button className="btn btn-primary w-full !py-3 text-body" onClick={() => (i < CARDS.length - 1 ? setI(i + 1) : done())}>
          {i < CARDS.length - 1 ? t('Next') : t('Get started')}
        </button>
      </div>
    </div>
  )
}
