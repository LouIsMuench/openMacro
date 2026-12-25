import { DEVICE_LOCAL_SETTINGS, type AppData, type DeletionKind, type DeletionMarks, type Settings } from './appState'
import { recomputeDays } from './foodLog'
import type { ISODate } from './types'

/**
 * Three-way merge for syncing two devices. `base` is the state both sides had at the last successful
 * sync (kept device-local). For every record — day, entry, food, meal, and each top-level value — the
 * side that changed it since `base` wins; if both changed the same record, the newer state wins.
 * Deletions are seen as "changed to absent". Without a base (first sync, lost base) everything from both sides
 * is kept — except entries, foods and meals with a deletion mark (`deleted`, see recordDeletions).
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
  // Id maps built once per merge (not per record: that was quadratic in the number of entries).
  const logMaps = [byId(b?.foodLogs), byId(local.foodLogs)!, byId(remote.foodLogs)!] as const
  const foodMaps = [byId(b?.foods), byId(local.foods)!, byId(remote.foods)!] as const
  const logs = mergeKeyed(...logMaps, localWins)
  const foods = mergeKeyed(...foodMaps, localWins)
  const meals = mergeKeyed(byId(b?.meals), byId(local.meals)!, byId(remote.meals)!, localWins)
  const byDate = <T extends { date: string }>(xs: T[] | undefined) => (xs ? Object.fromEntries(xs.map((x) => [x.date, x])) : undefined)
  const checkIns = Object.values(mergeKeyed(byDate(b?.checkIns), byDate(local.checkIns ?? [])!, byDate(remote.checkIns ?? [])!, localWins)).sort((x, y) =>
    x.date.localeCompare(y.date),
  )
  for (const [bm, lm, rm] of [logMaps, foodMaps]) for (const k of new Set([...Object.keys(lm), ...Object.keys(rm)])) count(bm?.[k], lm[k], rm[k])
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
  const idsByDate = (xs: AppData['foodLogs']) => {
    const byDate = new Map<ISODate, string[]>()
    for (const l of xs) {
      const ids = byDate.get(l.date)
      if (ids) ids.push(l.id)
      else byDate.set(l.date, [l.id])
    }
    return (date: ISODate) => JSON.stringify((byDate.get(date) ?? []).sort())
  }
  data = mergeDeletions(base, local, remote, data, localWins, now)
  const [mine, theirs, merged] = [local.foodLogs, remote.foodLogs, data.foodLogs].map(idsByDate)
  const touched = new Set([...local.foodLogs, ...remote.foodLogs, ...data.foodLogs].map((l) => l.date))
  const recompute = [...touched].filter((d) => merged(d) !== mine(d) || merged(d) !== theirs(d))
  if (recompute.length) data = { ...recomputeDays(data, recompute), updatedAt: data.updatedAt }
  return { data, conflicts }
}

// ---------------------------------------------------------------- deletion marks

const KINDS: DeletionKind[] = ['foodLogs', 'foods', 'meals']
/** Deletion marks older than this are dropped (a device offline for longer may bring such a record back). */
export const DELETION_MARK_MS = 365 * 86_400_000

const prune = (m: Record<string, number> | undefined, now: number) => {
  if (!m) return undefined
  const out = Object.fromEntries(Object.entries(m).filter(([, at]) => now - at < DELETION_MARK_MS))
  return Object.keys(out).length ? out : undefined
}
const clean = (marks: DeletionMarks): DeletionMarks | undefined => {
  const out: DeletionMarks = {}
  for (const k of KINDS) if (marks[k] && Object.keys(marks[k]!).length) out[k] = marks[k]
  return Object.keys(out).length ? out : undefined
}

/**
 * Records in `next.deleted` every entry, food or meal that `prev` had and `next` no longer has (at `now`), and
 * clears the mark of one that is back (undo). Returns `next` itself when no mark changes.
 */
export function recordDeletions(prev: Pick<AppData, DeletionKind | 'deleted'>, next: AppData, now = Date.now()): AppData {
  let changed = false
  const marks: DeletionMarks = { ...next.deleted }
  for (const k of KINDS) {
    const before = prev[k] ?? []
    const after = next[k] ?? []
    if (before === after) continue
    const ids = new Set(after.map((x) => x.id))
    const m = { ...marks[k] }
    for (const x of before) {
      if (ids.has(x.id) || m[x.id] != null) continue
      m[x.id] = now
      changed = true
    }
    for (const id of ids) {
      if (m[id] == null) continue
      delete m[id]
      changed = true
    }
    marks[k] = m
  }
  if (!changed) return next
  for (const k of KINDS) marks[k] = prune(marks[k], now)
  return { ...next, deleted: clean(marks) }
}

/** Merges both sides' deletion marks (per id like any record) and, on a first sync, applies them. */
export function mergeDeletions(base: AppData | null, local: AppData, remote: AppData, merged: AppData, localWins: boolean, now = Date.now()): AppData {
  if (!local.deleted && !remote.deleted && !base?.deleted) return merged
  const marks: DeletionMarks = {}
  for (const k of KINDS) marks[k] = prune(mergeKeyed(base?.deleted?.[k], local.deleted?.[k] ?? {}, remote.deleted?.[k] ?? {}, localWins), now)
  let data: AppData = { ...merged, deleted: clean(marks) }
  // With a base the three-way merge already saw the deletion as "changed to absent". Without one (first sync,
  // lost base) both sides' records are kept — a record either side deleted must not come back.
  if (!base) {
    const gone = (k: DeletionKind) => (x: { id: string }) => marks[k]?.[x.id] == null
    data = {
      ...data,
      foodLogs: data.foodLogs.filter(gone('foodLogs')),
      foods: data.foods.filter(gone('foods')),
      meals: (data.meals ?? []).filter(gone('meals')),
    }
  }
  return data
}
