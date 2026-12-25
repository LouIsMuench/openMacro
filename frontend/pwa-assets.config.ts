import { defineConfig, minimal2023Preset as preset } from '@vite-pwa/assets-generator/config'
import { THEME_BG } from './src/lib/theme.ts'

// Regenerate icons from public/icon.svg:  npx pwa-assets-generator
// Maskable/Apple icons get the app background and no extra padding: the ring already sits inside the safe zone.
const bg = { background: THEME_BG.dark, fit: 'contain' } as const

export default defineConfig({
  headLinkOptions: { preset: '2023' },
  preset: {
    ...preset,
    maskable: { ...preset.maskable, padding: 0, resizeOptions: bg },
    apple: { ...preset.apple, padding: 0, resizeOptions: bg },
  },
  images: ['public/icon.svg'],
})
