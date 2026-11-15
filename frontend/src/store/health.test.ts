import { describe, expect, it, vi } from 'vitest'
import { importHealthCsv } from './health'

describe('health CSV file import', () => {
  it('rejects a file over 50 MB before reading it', async () => {
    const big = new File(['date,steps\n2026-11-02,9000'], 'big.csv')
    Object.defineProperty(big, 'size', { value: 50 * 1024 * 1024 + 1 })
    const read = vi.spyOn(big, 'text')
    await expect(importHealthCsv(big)).rejects.toThrow(/50 MB/)
    expect(read).not.toHaveBeenCalled()
  })
})
