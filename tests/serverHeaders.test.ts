import { describe, expect, it } from 'vitest'
import { buildCsp, convexHost, posthogOrigins, securityHeaders } from '../server/headers.ts'

describe('convexHost', () => {
  it('accepts https URLs only', () => {
    expect(convexHost('https://a.convex.cloud')).toBe('a.convex.cloud')
    expect(convexHost('http://a.convex.cloud')).toBeNull()
    expect(convexHost('not a url')).toBeNull()
    expect(convexHost(undefined)).toBeNull()
  })
})

describe('buildCsp', () => {
  it('locks down by default', () => {
    const csp = buildCsp({})
    expect(csp).toContain("default-src 'self'")
    expect(csp).toContain("frame-ancestors 'none'")
    expect(csp).toContain("object-src 'none'")
    expect(csp).not.toContain('unsafe-inline')
    expect(csp).not.toContain('unsafe-eval')
  })

  it('allows only the Convex host for connections', () => {
    const csp = buildCsp({ VITE_CONVEX_URL: 'https://a.convex.cloud' })
    expect(csp).toContain("connect-src 'self' https://a.convex.cloud wss://a.convex.cloud")
  })
})

describe('securityHeaders', () => {
  it('sets every required header', () => {
    const headers = securityHeaders({})
    for (const name of [
      'Content-Security-Policy',
      'Strict-Transport-Security',
      'X-Content-Type-Options',
      'Referrer-Policy',
      'Permissions-Policy',
      'Cross-Origin-Opener-Policy',
      'Cross-Origin-Resource-Policy',
    ]) {
      expect(headers[name], name).toBeTruthy()
    }
    expect(headers['X-Content-Type-Options']).toBe('nosniff')
    expect(headers['Strict-Transport-Security']).toMatch(/max-age=\d{8,}/)
  })
})

describe('PostHog in the CSP', () => {
  const key = 'VITE_PUBLIC_POSTHOG_PROJECT_TOKEN'
  const host = 'VITE_PUBLIC_POSTHOG_HOST'

  it('adds no PostHog origin without a token', () => {
    expect(posthogOrigins({})).toEqual([])
    expect(posthogOrigins({ [host]: 'https://eu.i.posthog.com' })).toEqual([])
    expect(buildCsp({})).not.toContain('posthog')
  })

  it('allows the default cloud host and its assets host', () => {
    expect(posthogOrigins({ [key]: 'phc_test' })).toEqual([
      'https://us.i.posthog.com',
      'https://us-assets.i.posthog.com',
    ])
    const csp = buildCsp({ [key]: 'phc_test' })
    expect(csp).toContain(
      "script-src 'self' https://us.i.posthog.com https://us-assets.i.posthog.com",
    )
    expect(csp).toContain('connect-src')
  })

  it('allows only the host of a self-hosted PostHog', () => {
    expect(posthogOrigins({ [key]: 'phc_test', [host]: 'https://ph.example.org' })).toEqual([
      'https://ph.example.org',
    ])
  })

  it('refuses a host that is not https', () => {
    expect(posthogOrigins({ [key]: 'phc_test', [host]: 'http://ph.example.org' })).toEqual([])
  })

  it('refuses a host that is not a URL', () => {
    expect(posthogOrigins({ [key]: 'phc_test', [host]: 'nope' })).toEqual([])
  })
})
