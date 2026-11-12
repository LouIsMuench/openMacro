import { rmSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import basicSsl from '@vitejs/plugin-basic-ssl'
import { VitePWA } from 'vite-plugin-pwa'

/** Vite copies public/ verbatim — make sure the private dev seed never ends up in a deployable build. */
function stripLocalSeed(): Plugin {
  let outDir = 'dist'
  return {
    name: 'openmacro:strip-local-seed',
    apply: 'build',
    configResolved(c) {
      outDir = resolve(c.root, c.build.outDir)
    },
    closeBundle() {
      rmSync(resolve(outDir, 'local_seed.json'), { force: true })
    },
  }
}

/** Android build (Capacitor): files load from the APK, so relative paths and no service worker. */
const native = !!process.env.OPENMACRO_NATIVE

/**
 * Content-Security-Policy for the static web build: the app may only reach itself, Open Food Facts and the two
 * AI providers with a fixed address (OpenRouter, OpenAI). Self-hosting sets the same policy as a header in
 * web/nginx.conf.template, plus CSP_CONNECT_EXTRA for a sync server or AI address elsewhere.
 * A static build that syncs with a server on another origin (e.g. GitHub Pages + a Pi) adds it at build time:
 * CSP_CONNECT_EXTRA="https://pi.tailnet.ts.net" npm run build.
 * Not in the Android build: there the sync server and an own AI address are always another origin, so
 * connect-src cannot be fixed at build time. Not in the dev server either (Vite needs inline scripts and its
 * WebSocket).
 */
export const CSP = [
  "default-src 'self'",
  `connect-src 'self' https://world.openfoodfacts.org https://openrouter.ai https://api.openai.com${process.env.CSP_CONNECT_EXTRA?.trim() ? ` ${process.env.CSP_CONNECT_EXTRA.trim()}` : ''}`,
  "img-src 'self' data: blob: https://images.openfoodfacts.org",
  "style-src 'self' 'unsafe-inline'",
  "script-src 'self'",
  "font-src 'self'",
  "media-src 'self' blob:",
  "worker-src 'self'",
].join('; ')

function contentSecurityPolicy(): Plugin {
  return {
    name: 'openmacro:csp',
    apply: 'build',
    transformIndexHtml: () => (native ? [] : [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' }]),
  }
}

export default defineConfig({
  // GitHub Pages serves project sites under /<repo>/ — the deploy workflow sets VITE_BASE accordingly.
  base: native ? './' : (process.env.VITE_BASE ?? '/'),
  plugins: [
    react(),
    tailwindcss(),
    stripLocalSeed(),
    contentSecurityPolicy(),
    // VITE_HTTPS=1: self-signed HTTPS so phones on the LAN get a secure context (camera / getUserMedia).
    process.env.VITE_HTTPS ? basicSsl({ name: 'openmacro-dev' }) : null,
    native
      ? null
      : VitePWA({
          registerType: 'autoUpdate',
          injectRegister: 'auto',
          includeAssets: ['favicon.ico', 'apple-touch-icon-180x180.png', 'icon.svg'],
          manifest: {
            id: './',
            name: 'openMacro – Nutrition & Expenditure Coach',
            short_name: 'openMacro',
            description: 'Local-first calorie, macro and weight-trend tracker with adaptive TDEE coaching.',
            lang: 'en',
            start_url: './',
            scope: './',
            display: 'standalone',
            orientation: 'portrait',
            background_color: '#151312',
            theme_color: '#151312',
            categories: ['health', 'fitness', 'food'],
            icons: [
              { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
              { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
              { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
              { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
            ],
          },
          workbox: {
            // App shell + lazily loaded chunks (importer, ZXing) are precached → fully offline.
            globPatterns: ['**/*.{js,css,html,svg,png,ico,webmanifest}'],
            globIgnores: ['**/local_seed.json'],
            maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
            navigateFallback: 'index.html',
            // Never answer sync-API or Open Food Facts requests from the SW cache.
            navigateFallbackDenylist: [/\/api\//],
            cleanupOutdatedCaches: true,
          },
          devOptions: { enabled: false },
        }),
  ],
  server: {
    // Besides localhost/IPs: Docker service names (tests) and Tailscale MagicDNS names (*.ts.net).
    allowedHosts: ['frontend', 'frontend-https', '.ts.net'],
    // Polling is required for file changes on Windows bind mounts inside Docker.
    watch: process.env.VITE_POLL ? { usePolling: true, interval: 300 } : undefined,
    proxy: {
      '/api': process.env.VITE_API_PROXY ?? 'http://localhost:8787',
    },
  },
})
