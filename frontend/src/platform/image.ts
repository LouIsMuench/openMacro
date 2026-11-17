import { fitWithin } from '../lib/ai/image'

/**
 * A photo as JPEG for the AI request: longer edge at most 1568 px (`fitWithin`), quality 0.8, base64 without the
 * data-URL prefix. Works only in memory (canvas); nothing is written anywhere.
 */
export async function toJpegBase64(blob: Blob): Promise<string> {
  const bitmap = await createImageBitmap(blob)
  try {
    const { width, height } = fitWithin(bitmap.width, bitmap.height)
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('no canvas')
    ctx.drawImage(bitmap, 0, 0, width, height)
    const url = canvas.toDataURL('image/jpeg', 0.8)
    return url.slice(url.indexOf(',') + 1)
  } finally {
    bitmap.close()
  }
}
