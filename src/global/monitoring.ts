import type { CaptureResult, PostHog, PostHogConfig, Properties } from 'posthog-js'
import type { ClientEnv } from './env.ts'

export type PostHogTarget = Readonly<{ token: string; host: string }>

export type MonitoringClient = Pick<PostHog, 'init' | 'capture' | 'captureException'>

export type MonitoringLoader = () => Promise<MonitoringClient>

export type Release = Readonly<{ environment: string; sha: string | undefined }>

const DEFAULT_HOST = 'https://us.i.posthog.com'
const WEB_VITALS_EVENT = '$web_vitals'

export function posthogTarget(env: ClientEnv): PostHogTarget | null {
  if (!env.posthogToken) return null
  return { token: env.posthogToken, host: env.posthogHost ?? DEFAULT_HOST }
}

export function releaseOf(env: ClientEnv): Release {
  return { environment: env.appEnv ?? 'development', sha: env.gitSha }
}

export function tagEvent(event: CaptureResult, release: Release, ssr = false): CaptureResult {
  const tags: Properties = {
    environment: release.environment,
    ...(release.sha ? { release: release.sha } : {}),
    ...(event.event === WEB_VITALS_EVENT ? { ssr } : {}),
  }
  return { ...event, properties: { ...event.properties, ...tags } }
}

export function posthogOptions(target: PostHogTarget, release: Release): Partial<PostHogConfig> {
  return {
    api_host: target.host,
    capture_exceptions: { capture_unhandled_errors: true, capture_unhandled_rejections: true },
    capture_performance: { web_vitals: true, network_timing: false },
    person_profiles: 'identified_only',
    autocapture: false,
    capture_dead_clicks: false,
    capture_heatmaps: false,
    disable_session_recording: true,
    disable_surveys: true,
    mask_all_text: true,
    mask_all_element_attributes: true,
    save_referrer: false,
    persistence: 'memory',
    before_send: (event) => tagEvent(event, release),
  }
}

async function loadPostHog(): Promise<MonitoringClient> {
  const { default: posthog } = await import('posthog-js')
  return posthog
}

let client: MonitoringClient | null = null

export async function initMonitoring(
  env: ClientEnv,
  load: MonitoringLoader = loadPostHog,
): Promise<MonitoringClient | null> {
  const target = posthogTarget(env)
  if (!target) return null
  try {
    const posthog = await load()
    posthog.init(target.token, posthogOptions(target, releaseOf(env)))
    client = posthog
    return posthog
  } catch {
    return null
  }
}

export function captureException(error: unknown, properties?: Properties): void {
  client?.captureException(error, properties)
}

export function capture(event: string, properties?: Properties): void {
  client?.capture(event, properties)
}

export function resetMonitoringForTests(): void {
  client = null
}
