export type Env = Readonly<Record<string, string | undefined>>

export function convexHost(url: string | undefined): string | null {
  if (!url) return null
  try {
    const parsed = new URL(url)
    return parsed.protocol === 'https:' ? parsed.host : null
  } catch {
    return null
  }
}

const POSTHOG_DEFAULT_HOST = 'https://us.i.posthog.com'
const POSTHOG_CLOUD_SUFFIX = '.i.posthog.com'

export function posthogOrigins(env: Env): string[] {
  if (!env['VITE_PUBLIC_POSTHOG_PROJECT_TOKEN']) return []
  try {
    const parsed = new URL(env['VITE_PUBLIC_POSTHOG_HOST'] ?? POSTHOG_DEFAULT_HOST)
    if (parsed.protocol !== 'https:') return []
    const assets = parsed.host.endsWith(POSTHOG_CLOUD_SUFFIX)
      ? [`https://${parsed.host.replace(POSTHOG_CLOUD_SUFFIX, `-assets${POSTHOG_CLOUD_SUFFIX}`)}`]
      : []
    return [parsed.origin, ...assets]
  } catch {
    return []
  }
}

export function buildCsp(env: Env): string {
  const host = convexHost(env['VITE_CONVEX_URL'])
  const posthog = posthogOrigins(env)
  const connect = ["'self'", ...(host ? [`https://${host}`, `wss://${host}`] : []), ...posthog]
  const directives: [string, string[]][] = [
    ['default-src', ["'self'"]],
    ['script-src', ["'self'", ...posthog]],
    ['style-src', ["'self'"]],
    ['img-src', ["'self'", 'data:']],
    ['font-src', ["'self'"]],
    ['connect-src', connect],
    ['worker-src', ["'self'"]],
    ['object-src', ["'none'"]],
    ['base-uri', ["'self'"]],
    ['form-action', ["'self'"]],
    ['frame-ancestors', ["'none'"]],
  ]
  return directives.map(([name, values]) => [name, ...values].join(' ')).join('; ')
}

export function securityHeaders(env: Env): Record<string, string> {
  return {
    'Content-Security-Policy': buildCsp(env),
    'Strict-Transport-Security': 'max-age=63072000; includeSubDomains',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Cross-Origin-Resource-Policy': 'same-origin',
  }
}
