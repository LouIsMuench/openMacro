import { defineConfig, minimal2023Preset as preset } from '@vite-pwa/assets-generator/config'

// Regenerate icons from public/icon.svg:  npx pwa-assets-generator
// Maskable/Apple icons get the app background instead of white padding.
const bg = { background: '#0b0b0d', fit: 'contain' } as const

export default defineConfig({
  headLinkOptions: { preset: '2023' },
  preset: {
    ...preset,
    maskable: { ...preset.maskable, resizeOptions: bg },
    apple: { ...preset.apple, resizeOptions: bg },
  },
  images: ['public/icon.svg'],
})
