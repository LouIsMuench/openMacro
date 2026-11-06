import { DEVICE_LOCAL_SETTINGS, type AppData, type Settings } from './appState'
import { recomputeDays } from './foodLog'
import type { ISODate } from './types'

/**
 * Three-way merge for syncing two devices. `base` is the state both sides had at the last successful
 * sync (kept device-local). For every record — day, entry, food, meal, and each top-level value — the
 * side that changed it since `base` wins; if both changed the same record, the newer state wins.
 * Deletions are seen as "changed to absent", so no tombstones are needed. Without a base (first sync)
 * everything from both sides is kept.
 */

const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b)

function pick3<T>(base: T | undefined, local: T | undefined, remote: T | undefined, localWins: boolean, hasBase: boolean): T | undefined {
  // First sync: keep whatever exists; an empty value (null) never overrides real data.
  if (!hasBase) return local == null ? (remote ?? local) : remote == null ? local : localWins ? local : remote
  const l = !same(local, base),
    r = !same(remote, base)
  if (!l) return remote
  if (!r) return local
  return localWins ? local : remote
}

function mergeKeyed<T>(base: Record<string, T> | undefined, local: Record<string, T>, remote: Record<string, T>, localWins: boolean): Record<string, T> {
  const out: Record<string, T> = {}
  for (const k of new Set([...Object.keys(local), ...Object.keys(remote), ...Object.keys(base ?? {})])) {
    const v = pick3(base?.[k], local[k], remote[k], localWins, !!base)
    if (v !== undefined) out[k] = v
  }
  return out
}

const byId = <T extends { id: string }>(xs: T[] | undefined) => (xs ? Object.fromEntries(xs.map((x) => [x.id, x])) : undefined)

/** Keeps the local order, then appends records that only exist remotely. */
function ordered<T extends { id: string }>(merged: Record<string, T>, local: T[], remote: T[]): T[] {
  const seen = new Set<string>()
  const out: T[] = []
  for (const x of [...local, ...remote]) {
    if (seen.has(x.id) || !merged[x.id]) continue
    seen.add(x.id)
    out.push(merged[x.id])
  }
  return out
}

export interface MergeResult {
  data: AppData
  conflicts: number
}

export function mergeStates(base: AppData | null, local: AppData, remote: AppData, now = Date.now()): MergeResult {
  const localWins = local.updatedAt >= remote.updatedAt
  const b = base ?? undefined
  let conflicts = 0
  const count = <T>(bv: T | undefined, lv: T | undefined, rv: T | undefined) => {
    if (b && !same(lv, bv) && !same(rv, bv) && !same(lv, rv)) conflicts++
  }

  const days = mergeKeyed(b?.days, local.days, remote.days, localWins)
  const logs = mergeKeyed(byId(b?.foodLogs), byId(local.foodLogs)!, byId(remote.foodLogs)!, localWins)
  const foods = mergeKeyed(byId(b?.foods), byId(local.foods)!, byId(remote.foods)!, localWins)
  const meals = mergeKeyed(byId(b?.meals), byId(local.meals)!, byId(remote.meals)!, localWins)
  const byDate = <T extends { date: string }>(xs: T[] | undefined) => (xs ? Object.fromEntries(xs.map((x) => [x.date, x])) : undefined)
  const checkIns = Object.values(mergeKeyed(byDate(b?.checkIns), byDate(local.checkIns ?? [])!, byDate(remote.checkIns ?? [])!, localWins)).sort((x, y) =>
    x.date.localeCompare(y.date),
  )
  for (const k of new Set([...local.foodLogs, ...remote.foodLogs].map((x) => x.id))) {
    count(byId(b?.foodLogs)?.[k], byId(local.foodLogs)![k], byId(remote.foodLogs)![k])
  }
  for (const k of new Set([...local.foods, ...remote.foods].map((x) => x.id))) count(byId(b?.foods)?.[k], byId(local.foods)![k], byId(remote.foods)![k])
  // (Day totals follow from entries, so they are not counted as conflicts.)

  // Synced settings field by field; device-local ones (sync URL, token, backups) always stay local.
  const settingKeys = new Set([...Object.keys(local.settings), ...Object.keys(remote.settings)]) as Set<keyof Settings>
  const settings = { ...local.settings }
  for (const k of settingKeys) {
    if ((DEVICE_LOCAL_SETTINGS as readonly string[]).includes(k)) continue
    const v = pick3(b?.settings[k], local.settings[k], remote.settings[k], localWins, !!b)
    if (v === undefined) delete settings[k]
    else (settings as Record<string, unknown>)[k] = v
  }

  const scalar = <K extends 'initialized' | 'source' | 'profile' | 'startDate' | 'initialTdee' | 'initialTrendWeight' | 'targets' | 'goals'>(k: K) =>
    pick3(b?.[k], local[k], remote[k], localWins, !!b) as AppData[K]

  const foodLogs = ordered(logs, local.foodLogs, remote.foodLogs)
  let data: AppData = {
    ...local,
    initialized: local.initialized || remote.initialized,
    source: scalar('source'),
    profile: scalar('profile'),
    startDate: [scalar('startDate'), local.startDate, remote.startDate].filter((d): d is ISODate => !!d).sort()[0] ?? null,
    initialTdee: scalar('initialTdee'),
    initialTrendWeight: scalar('initialTrendWeight'),
    targets: scalar('targets'),
    goals: scalar('goals') ?? [],
    checkIns,
    days,
    foodLogs,
    foods: ordered(foods, local.foods, remote.foods),
    meals: ordered(meals, local.meals ?? [], remote.meals ?? []),
    settings,
    updatedAt: Math.max(now, local.updatedAt + 1, remote.updatedAt + 1),
  }

  // Day totals follow the merged entries wherever entries changed on either side.
  const logsOf = (xs: AppData['foodLogs'], date: ISODate) =>
    JSON.stringify(
      xs
        .filter((l) => l.date === date)
        .map((l) => l.id)
        .sort(),
    )
  const touched = new Set<ISODate>()
  for (const l of [...local.foodLogs, ...remote.foodLogs, ...foodLogs]) touched.add(l.date)
  const recompute = [...touched].filter((d) => logsOf(foodLogs, d) !== logsOf(local.foodLogs, d) || logsOf(foodLogs, d) !== logsOf(remote.foodLogs, d))
  if (recompute.length) data = { ...recomputeDays(data, recompute), updatedAt: data.updatedAt }
  return { data, conflicts }
}
