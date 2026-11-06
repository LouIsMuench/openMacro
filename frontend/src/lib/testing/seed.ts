import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import type { ImportedDataset } from '../types'

/** Gitignored local dev seed produced by scripts/prepare_seed.py. Benchmarks skip when absent. */
export const SEED_PATH = fileURLToPath(new URL('../../../public/local_seed.json', import.meta.url))
export const hasSeed = existsSync(SEED_PATH)

export function loadSeed(): ImportedDataset {
  return JSON.parse(readFileSync(SEED_PATH, 'utf8')) as ImportedDataset
}

/** Mean absolute error over indices where both series have a value. */
export function mae(ours: (number | null)[], ref: (number | null | undefined)[]): { mae: number; n: number } {
  let sum = 0,
    n = 0
  ours.forEach((x, i) => {
    const r = ref[i]
    if (x != null && r != null) {
      sum += Math.abs(x - r)
      n++
    }
  })
  return { mae: sum / n, n }
}
