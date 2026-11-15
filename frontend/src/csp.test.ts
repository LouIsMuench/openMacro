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
