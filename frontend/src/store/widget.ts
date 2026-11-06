import { registerPlugin } from '@capacitor/core'
import { t } from '../i18n'
import { todayISO } from '../lib/dates'
import { targetsForDate } from '../lib/program'
import { isNative } from '../platform'
import { selectDerived } from './selectors'
import { useStore } from './useStore'
import { eu, roundE } from '../lib/format'

/** Home-screen widget "kcal left" (Android app): the app writes today's snapshot, KcalWidget.kt renders it. */
interface WidgetBridge {
  update(o: {
    date: string
    eaten: number
    target: number
    protein: number
    proteinTarget: number
    unit: string
    labelLeft: string
    labelOver: string
  }): Promise<void>
}
const Widget = registerPlugin<WidgetBridge>('WidgetBridge')

let last = ''

export async function updateWidget() {
  if (!isNative()) return
  const s = useStore.getState()
  const today = todayISO()
  const base = selectDerived(s, today).targets
  const target = base ? targetsForDate(base, s.settings.program, today) : null
  const day = s.days[today]
  const snapshot = {
    date: today,
    // In the chosen energy unit (kcal / kJ).
    eaten: roundE(day?.calories ?? 0),
    target: roundE(target?.kcal ?? 0),
    protein: Math.round(day?.protein ?? 0),
    proteinTarget: Math.round(target?.proteinG ?? 0),
    unit: eu(),
    labelLeft: t('{unit} left'),
    labelOver: t('{unit} over'),
  }
  const key = JSON.stringify(snapshot)
  if (key === last) return
  last = key
  await Widget.update(snapshot)
}

/** After start, a few seconds after the day's data changes, and on return to the app. */
export async function installWidget() {
  if (!isNative()) return
  const run = () => void updateWidget().catch(() => {})
  run()
  let timer: ReturnType<typeof setTimeout> | undefined
  useStore.subscribe((s, prev) => {
    if (s.days === prev.days && s.targets === prev.targets && s.settings === prev.settings) return
    clearTimeout(timer)
    timer = setTimeout(run, 2000)
  })
  const { App } = await import('@capacitor/app')
  await App.addListener('resume', run)
}
