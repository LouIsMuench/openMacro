// Writes the Android launcher icons and splash images from the sources in assets/ (made by make-app-icons.mjs),
// without extra tools: every existing PNG under android/app/src/main/res is redrawn at its current size.
// (Same result as `npx @capacitor/assets generate --android`, for when that package is not installed.)
import { readdirSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const root = fileURLToPath(new URL('..', import.meta.url))
const res = join(root, 'android/app/src/main/res')
const src = (name) => join(root, 'assets', name)
const BG = '#151312'
// Logo size on the 2732 px splash source (see make-app-icons.mjs).
const SPLASH_LOGO = 640 / 2732

const logo = await sharp(src('icon-only.png')).toBuffer()

for (const dir of readdirSync(res)) {
  const path = join(res, dir)
  if (!statSync(path).isDirectory()) continue
  for (const file of readdirSync(path).filter((f) => f.endsWith('.png'))) {
    const target = join(path, file)
    const { width, height } = await sharp(target).metadata()
    let out
    if (file === 'ic_launcher.png') out = sharp(src('icon-only.png')).resize(width, height)
    else if (file === 'ic_launcher_round.png') {
      const mask = Buffer.from(`<svg width="${width}" height="${height}"><circle cx="${width / 2}" cy="${height / 2}" r="${width / 2}"/></svg>`)
      out = sharp(await sharp(src('icon-only.png')).resize(width, height).toBuffer()).composite([{ input: mask, blend: 'dest-in' }])
    } else if (file === 'ic_launcher_foreground.png') out = sharp(src('icon-foreground.png')).resize(width, height)
    else if (file === 'ic_launcher_background.png') out = sharp(src('icon-background.png')).resize(width, height)
    else if (file === 'splash.png') {
      const size = Math.round(Math.max(width, height) * SPLASH_LOGO)
      const img = await sharp(logo).resize(size, size).toBuffer()
      out = sharp({ create: { width, height, channels: 4, background: BG } }).composite([{ input: img, gravity: 'center' }])
    } else continue
    writeFileSync(target, await out.png().toBuffer())
    console.log(`${dir}/${file} ${width}×${height}`)
  }
}
