import { registerPlugin } from '@capacitor/core'
import { todayISO } from '../lib/dates'
import { planNutritionWrite } from '../lib/healthWrite'
import { isNative } from '../platform'
import { useStore } from './useStore'

/**
 * Optional: daily nutrition totals → Health Connect (Android app, Phase 4.5), via the app's own
 * HealthNutritionPlugin.kt. Off by default; turned on in More → Health Connect.
 */
interface HealthNutritionPlugin {
  hasWritePermission(): Promise<{ granted: boolean }>
  requestWritePermission(): Promise<{ granted: boolean }>
  writeDays(o: { days: { date: string; kcal: number; protein: number; fat: number; carbs: number; version: number }[] }): Promise<{ written: number }>
  deleteDays(o: { dates: string[] }): Promise<{ deleted: number }>
}
const HealthNutrition = registerPlugin<HealthNutritionPlugin>('HealthNutrition')

/** Asks for the write permission and turns writing on (false = not granted). */
export async function enableNutritionWrite(): Promise<boolean> {
  const { granted } = await HealthNutrition.requestWritePermission()
  if (!granted) return false
  useStore.getState().updateSettings({ healthWriteNutrition: true, healthWrittenMemo: {} })
  await writeNutritionNow()
  return true
}

export function disableNutritionWrite() {
  useStore.getState().updateSettings({ healthWriteNutrition: false })
}

let running: Promise<void> | null = null

/** Writes changed days of the last 30, deletes emptied ones, remembers what was written. */
export async function writeNutritionNow(): Promise<void> {
  const { settings, days } = useStore.getState()
  if (!isNative() || !settings.healthWriteNutrition) return
  if (running) return running
  running = (async () => {
    const plan = planNutritionWrite(days, settings.healthWrittenMemo ?? {}, todayISO())
    if (!plan.write.length && !plan.remove.length) return
    const version = Date.now() // higher than any earlier write of the same day → Health Connect updates the record
    if (plan.write.length) await HealthNutrition.writeDays({ days: plan.write.map((d) => ({ ...d, version })) })
    if (plan.remove.length) await HealthNutrition.deleteDays({ dates: plan.remove })
    useStore.getState().updateSettings({ healthWrittenMemo: plan.memo })
  })().finally(() => {
    running = null
  })
  return running
}

/** At start, on return to the app and a few seconds after the day totals change. */
export async function installNutritionWrite() {
  if (!isNative()) return
  const run = () =>
    void writeNutritionNow().catch(() => {
      /* permission revoked – the settings page shows it */
    })
  run()
  let timer: ReturnType<typeof setTimeout> | undefined
  let days = useStore.getState().days
  useStore.subscribe((s) => {
    if (s.days === days) return
    days = s.days
    clearTimeout(timer)
    timer = setTimeout(run, 5000)
  })
  const { App } = await import('@capacitor/app')
  await App.addListener('resume', run)
}

export const hasNutritionWritePermission = async () => (isNative() ? (await HealthNutrition.hasWritePermission()).granted : false)
