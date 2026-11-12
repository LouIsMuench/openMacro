import { fitWithin } from '../lib/ai/image'

/**
 * A photo as JPEG for the AI request: longer edge at most `maxEdge` px, quality 0.8, base64 without the
 * data-URL prefix. Works only in memory (canvas); nothing is written anywhere.
 */
export async function toJpegBase64(blob: Blob, maxEdge = 1568, quality = 0.8): Promise<string> {
  const bitmap = await createImageBitmap(blob)
  try {
    const { width, height } = fitWithin(bitmap.width, bitmap.height, maxEdge)
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('no canvas')
    ctx.drawImage(bitmap, 0, 0, width, height)
    const url = canvas.toDataURL('image/jpeg', quality)
    return url.slice(url.indexOf(',') + 1)
  } finally {
    bitmap.close()
  }
}
