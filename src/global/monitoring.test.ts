import type { CaptureResult } from 'posthog-js'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { parseClientEnv } from './env.ts'
import {
  capture,
  captureException,
  initMonitoring,
  posthogOptions,
  posthogTarget,
  releaseOf,
  resetMonitoringForTests,
  tagEvent,
  type MonitoringClient,
} from './monitoring.ts'

function fakeClient() {
  return { init: vi.fn(), capture: vi.fn(), captureException: vi.fn() } satisfies MonitoringClient
}

const withKey = parseClientEnv({
  VITE_PUBLIC_POSTHOG_PROJECT_TOKEN: 'phc_test',
  VITE_GIT_SHA: 'abc123',
  VITE_APP_ENV: 'staging',
})

function event(name: string): CaptureResult {
  return { uuid: 'u', event: name, properties: { a: 1 } }
}

afterEach(() => {
  resetMonitoringForTests()
})

describe('no key', () => {
  it('has no target', () => {
    expect(posthogTarget(parseClientEnv({}))).toBeNull()
    expect(
      posthogTarget(parseClientEnv({ VITE_PUBLIC_POSTHOG_HOST: 'https://ph.example.org' })),
    ).toBeNull()
  })

  it('never loads PostHog', async () => {
    const load = vi.fn()
    expect(await initMonitoring(parseClientEnv({}), load)).toBeNull()
    expect(load).not.toHaveBeenCalled()
  })

  it('makes capture calls do nothing', () => {
    expect(() => {
      captureException(new Error('boom'))
      capture('clicked')
    }).not.toThrow()
  })
})

describe('with a key', () => {
  it('uses the default host and an explicit host', () => {
    expect(posthogTarget(withKey)?.host).toBe('https://us.i.posthog.com')
    const own = parseClientEnv({
      VITE_PUBLIC_POSTHOG_PROJECT_TOKEN: 'phc_test',
      VITE_PUBLIC_POSTHOG_HOST: 'https://ph.example.org',
    })
    expect(posthogTarget(own)).toEqual({ token: 'phc_test', host: 'https://ph.example.org' })
  })

  it('initializes the client once with the token', async () => {
    const posthog = fakeClient()
    expect(await initMonitoring(withKey, () => Promise.resolve(posthog))).toBe(posthog)
    expect(posthog.init).toHaveBeenCalledWith(
      'phc_test',
      expect.objectContaining({ api_host: 'https://us.i.posthog.com' }),
    )
  })

  it('captures unhandled errors and rejections', () => {
    const target = { token: 'phc_test', host: 'https://us.i.posthog.com' }
    const options = posthogOptions(target, releaseOf(withKey))
    expect(options.capture_exceptions).toEqual({
      capture_unhandled_errors: true,
      capture_unhandled_rejections: true,
    })
    expect(options.capture_performance).toEqual({ web_vitals: true, network_timing: false })
    expect(options.autocapture).toBe(false)
    expect(options.disable_session_recording).toBe(true)
  })

  it('sends an error to PostHog', async () => {
    const posthog = fakeClient()
    await initMonitoring(withKey, () => Promise.resolve(posthog))
    const error = new Error('boom')
    captureException(error, { source: 'ui' })
    capture('clicked', { n: 1 })
    expect(posthog.captureException).toHaveBeenCalledWith(error, { source: 'ui' })
    expect(posthog.capture).toHaveBeenCalledWith('clicked', { n: 1 })
  })

  it('stays off when PostHog fails to load', async () => {
    expect(await initMonitoring(withKey, () => Promise.reject(new Error('blocked')))).toBeNull()
    expect(() => {
      captureException(new Error('boom'))
    }).not.toThrow()
  })
})

describe('tagEvent', () => {
  const release = releaseOf(withKey)

  it('adds the environment and the release', () => {
    expect(tagEvent(event('clicked'), release).properties).toEqual({
      a: 1,
      environment: 'staging',
      release: 'abc123',
    })
  })

  it('adds ssr to web vitals only', () => {
    expect(tagEvent(event('$web_vitals'), release).properties).toMatchObject({ ssr: false })
    expect(tagEvent(event('clicked'), release).properties).not.toHaveProperty('ssr')
    expect(tagEvent(event('$web_vitals'), release, true).properties).toMatchObject({ ssr: true })
  })

  it('omits the release without a commit and defaults the environment', () => {
    const bare = releaseOf(parseClientEnv({}))
    expect(tagEvent(event('x'), bare).properties).toEqual({ a: 1, environment: 'development' })
  })

  it('runs before send', () => {
    const target = { token: 'phc_test', host: 'https://us.i.posthog.com' }
    const beforeSend = posthogOptions(target, release).before_send
    const hook = Array.isArray(beforeSend) ? beforeSend[0] : beforeSend
    expect(hook?.(event('clicked'))?.properties).toMatchObject({ environment: 'staging' })
  })
})
