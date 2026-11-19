import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { buildCsp } from '../csp'

const directives = (csp: string) => csp.split('; ')

describe('buildCsp', () => {
  it('web build: fixed connect-src plus object-src, base-uri and form-action', () => {
    const d = directives(buildCsp(false))
    expect(d).toContain("connect-src 'self' https://world.openfoodfacts.org https://openrouter.ai https://api.openai.com")
    expect(d).toContain("script-src 'self'")
    expect(d).toContain("object-src 'none'")
    expect(d).toContain("base-uri 'self'")
    expect(d).toContain("form-action 'self'")
    expect(d.join('; ')).not.toContain('frame-ancestors')
  })

  it('web build appends CSP_CONNECT_EXTRA to connect-src', () => {
    expect(directives(buildCsp(false, '  https://pi.tailnet.ts.net http://localhost:11434 '))).toContain(
      "connect-src 'self' https://world.openfoodfacts.org https://openrouter.ai https://api.openai.com https://pi.tailnet.ts.net http://localhost:11434",
    )
  })

  it('native build: same directives, only connect-src is *', () => {
    const web = directives(buildCsp(false))
    const native = directives(buildCsp(true, 'https://ignored.example'))
    expect(native).toContain('connect-src *')
    expect(native).toContain("script-src 'self'")
    expect(native).toContain("object-src 'none'")
    expect(native.filter((x) => !x.startsWith('connect-src'))).toEqual(web.filter((x) => !x.startsWith('connect-src')))
  })

  it.each(["https://a.example; script-src 'unsafe-inline'", "'unsafe-eval'", 'https://a.example,https://b', 'data:\nx'])(
    'rejects CSP_CONNECT_EXTRA %j',
    (extra) => {
      expect(() => buildCsp(false, extra)).toThrow(/CSP_CONNECT_EXTRA/)
      expect(() => buildCsp(true, extra)).toThrow(/CSP_CONNECT_EXTRA/)
    },
  )
})

describe('self-hosting header (web/security-headers.inc.template)', () => {
  it('sends the web build policy plus frame-ancestors (a meta tag cannot carry it)', () => {
    const template = readFileSync(new URL('../../web/security-headers.inc.template', import.meta.url), 'utf-8')
    const policies = [...template.matchAll(/^add_header Content-Security-Policy "([^"]*)" always;$/gm)].map((m) => m[1])
    expect(policies).toHaveLength(1)
    // buildCsp rejects `$ { } _`, so the envsubst placeholder is swapped for a legal address before comparing.
    const placeholder = '$' + '{CSP_CONNECT_EXTRA}'
    const sentinel = 'https://extra.example'
    expect(policies[0]).toContain(placeholder)
    expect(policies[0].replace(placeholder, sentinel)).toBe(`${buildCsp(false, sentinel)}; frame-ancestors 'none'`)
  })
})
