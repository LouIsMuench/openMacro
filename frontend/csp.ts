/**
 * Content-Security-Policy of the built app (meta tag, see vite.config.ts). The web build may only reach itself,
 * Open Food Facts and the two AI providers with a fixed address (OpenRouter, OpenAI); `extra` (CSP_CONNECT_EXTRA)
 * adds addresses such as a sync server on another origin. Self-hosting sends the same policy as a header
 * (web/security-headers.inc.template).
 * The Android build (`native`) keeps every directive except connect-src: there the sync server and an own AI
 * address (also a local http:// service) are always another origin and unknown at build time, so connect-src is `*`.
 * The app fetches no blob: or data: URLs, so `*` (network schemes only) is enough.
 */
const ALLOWED_EXTRA = /^[A-Za-z0-9:/.*\- ]*$/

export function buildCsp(native: boolean, extra = ''): string {
  const more = extra.trim()
  if (!ALLOWED_EXTRA.test(more)) {
    throw new Error(`CSP_CONNECT_EXTRA may only contain addresses separated by spaces (letters, digits and : / . * -), got: ${JSON.stringify(extra)}`)
  }
  const connect = native
    ? 'connect-src *'
    : `connect-src 'self' https://world.openfoodfacts.org https://openrouter.ai https://api.openai.com${more ? ` ${more}` : ''}`
  return [
    "default-src 'self'",
    connect,
    "img-src 'self' data: blob: https://images.openfoodfacts.org",
    "style-src 'self' 'unsafe-inline'",
    "script-src 'self'",
    "font-src 'self'",
    "media-src 'self' blob:",
    "worker-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ')
}
