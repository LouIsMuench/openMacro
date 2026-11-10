// Builds the Android source images in assets/ from public/icon.svg, then:
//   npx @capacitor/assets generate --android --iconBackgroundColor '#151312' --splashBackgroundColor '#151312'
// Adaptive icons need the artwork without its rounded background, inside the central safe zone.
import { mkdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const svg = readFileSync(new URL('../public/icon.svg', import.meta.url), 'utf8')
const art = svg.replace(/<rect width="512" height="512"[^>]*\/>/, '') // drop the rounded background
const out = new URL('../assets/', import.meta.url)
mkdirSync(out, { recursive: true })
const file = (name) => fileURLToPath(new URL(name, out))

await sharp(Buffer.from(svg)).resize(1024, 1024).png().toFile(file('icon-only.png'))
// Foreground: the artwork's own margins are wide, so it is rendered nearly full size; the content then
// spans about half the canvas, inside the ~66 % circle Android keeps visible.
const fg = await sharp(Buffer.from(art)).resize(1000, 1000).png().toBuffer()
await sharp({ create: { width: 1024, height: 1024, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
  .composite([{ input: fg, gravity: 'center' }]).png().toFile(file('icon-foreground.png'))
await sharp({ create: { width: 1024, height: 1024, channels: 4, background: '#151312' } }).png().toFile(file('icon-background.png'))
// Splash: small centered logo on the app background.
const logo = await sharp(Buffer.from(svg)).resize(640, 640).png().toBuffer()
for (const name of ['splash.png', 'splash-dark.png']) {
  await sharp({ create: { width: 2732, height: 2732, channels: 4, background: '#151312' } })
    .composite([{ input: logo, gravity: 'center' }]).png().toFile(file(name))
}
console.log('assets/ ready')
