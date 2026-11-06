import { describe, expect, it } from 'vitest'
import { packJson, unpackJson } from './packJson'

describe('packed JSON', () => {
  const data = { foodLogs: Array.from({ length: 2000 }, (_, i) => ({ id: `l${i}`, foodName: 'Haferflocken', calories: 298, micros: { 'Iron (mg)': 3.4 } })) }

  it('round-trips and is much smaller than the JSON', async () => {
    const packed = await packJson(data)
    expect(packed).toHaveProperty('gz')
    const size = (packed as { gz: Blob }).gz.size
    expect(size).toBeLessThan(JSON.stringify(data).length / 8)
    expect(await unpackJson(packed)).toEqual(data)
  })

  it('reads older uncompressed copies and empty values', async () => {
    expect(await unpackJson(data)).toEqual(data)
    expect(await unpackJson(null)).toBeNull()
    expect(await unpackJson(undefined)).toBeNull()
  })
})
