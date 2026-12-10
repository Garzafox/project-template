import { PostHog } from 'posthog-node'

export type ErrorProperties = Readonly<Record<string, string | number | boolean>>

export type ErrorReporter = Readonly<{
  captureException: (error: unknown, properties?: ErrorProperties) => void
  shutdown: (timeoutMs: number) => Promise<void>
}>

export type MonitoringConfig = Readonly<{
  posthogToken: string | undefined
  posthogHost: string | undefined
  appEnv: string
  sourceCommit: string | undefined
}>

export type ProcessLike = Pick<NodeJS.Process, 'on' | 'exit'>

type PostHogClient = Pick<PostHog, 'captureException' | 'shutdown'>

export type ClientFactory = (token: string, host: string | undefined) => PostHogClient

export const DEFAULT_POSTHOG_HOST = 'https://us.i.posthog.com'
export const CRASH_FLUSH_MS = 2000
const DISTINCT_ID = 'server'

function createPostHog(token: string, host: string | undefined): PostHogClient {
  return new PostHog(token, {
    host: host ?? DEFAULT_POSTHOG_HOST,
    flushAt: 1,
    flushInterval: 0,
    disableGeoip: true,
  })
}

export function createErrorReporter(
  config: MonitoringConfig,
  makeClient: ClientFactory = createPostHog,
): ErrorReporter | null {
  if (!config.posthogToken) return null
  const client = makeClient(config.posthogToken, config.posthogHost)
  const tags = {
    environment: config.appEnv,
    ...(config.sourceCommit ? { release: config.sourceCommit } : {}),
  }
  return {
    captureException: (error, properties = {}) => {
      try {
        client.captureException(error, {
          distinctId: DISTINCT_ID,
          properties: { ...tags, ...properties },
        })
      } catch {
        return
      }
    },
    shutdown: (timeoutMs) => client.shutdown(timeoutMs),
  }
}

export function installCrashCapture(
  reporter: ErrorReporter | null,
  proc: ProcessLike = process,
  timeoutMs: number = CRASH_FLUSH_MS,
): void {
  let crashing = false
  const crash = async (error: unknown, origin: string): Promise<void> => {
    if (crashing) return
    crashing = true
    console.error(JSON.stringify({ event: 'server_crash', origin }))
    reporter?.captureException(error, { source: 'process-crash', origin })
    try {
      await Promise.race([
        reporter?.shutdown(timeoutMs),
        new Promise((resolve) => setTimeout(resolve, timeoutMs + 500)),
      ])
    } finally {
      proc.exit(1)
    }
  }
  proc.on('uncaughtException', (error) => void crash(error, 'uncaughtException'))
  proc.on('unhandledRejection', (reason) => void crash(reason, 'unhandledRejection'))
}
