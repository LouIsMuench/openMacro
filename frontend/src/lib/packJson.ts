/**
 * Gzip-compressed JSON for large device-local copies (e.g. the last synced state, B1). Food logs compress
 * about 8–10×. Without CompressionStream the value is kept as is.
 */
export type Packed<T> = { gz: Blob } | T

export async function packJson<T>(value: T): Promise<Packed<T>> {
  if (typeof CompressionStream === 'undefined') return value
  const stream = new Blob([JSON.stringify(value)]).stream().pipeThrough(new CompressionStream('gzip'))
  return { gz: await new Response(stream).blob() }
}

export async function unpackJson<T>(stored: Packed<T> | null | undefined): Promise<T | null> {
  if (stored == null) return null
  if (typeof stored === 'object' && 'gz' in stored && stored.gz instanceof Blob) {
    const stream = stored.gz.stream().pipeThrough(new DecompressionStream('gzip'))
    return JSON.parse(await new Response(stream).text()) as T
  }
  return stored as T // older, uncompressed copy
}
