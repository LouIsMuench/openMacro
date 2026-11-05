import { defineConfig } from 'vitest/config'

// Kept separate from vite.config.ts: the pure domain tests need no React/Tailwind plugins,
// and skipping them keeps test startup fast and free of native CSS tooling.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
})
