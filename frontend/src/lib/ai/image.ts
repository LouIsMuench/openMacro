/** Size a photo is scaled to before it is sent: the longer edge at most `max` px, never enlarged. */
export function fitWithin(width: number, height: number, max = 1568): { width: number; height: number } {
  if (!(width > 0) || !(height > 0)) return { width: 0, height: 0 }
  const k = Math.min(1, max / Math.max(width, height))
  return { width: Math.max(1, Math.round(width * k)), height: Math.max(1, Math.round(height * k)) }
}
