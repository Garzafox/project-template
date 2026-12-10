import { createServer } from 'node:http'
import { describe, expect, it, vi } from 'vitest'
import { createHandler } from '../server/handler.ts'
import {
  createErrorReporter,
  installCrashCapture,
  type ErrorReporter,
  type MonitoringConfig,
  type ProcessLike,
} from '../server/monitoring.ts'

const base: MonitoringConfig = {
  posthogToken: undefined,
  posthogHost: undefined,
  appEnv: 'test',
  sourceCommit: 'abc123',
}

function fakeReporter() {
  return {
    captureException: vi.fn<ErrorReporter['captureException']>(),
    shutdown: vi.fn<ErrorReporter['shutdown']>(() => Promise.resolve()),
  } satisfies ErrorReporter
}

function fakeProcess() {
  const handlers = new Map<string, (value: unknown) => void>()
  const exit = vi.fn<(code?: number | string | null) => never>()
  const proc: ProcessLike = {
    on: (event: string | symbol, listener: (value: unknown) => void) => {
      handlers.set(String(event), listener)
      return process
    },
    exit,
  }
  return { proc, handlers, exit }
}

describe('createErrorReporter', () => {
  it('is a no-op without a token', () => {
    const factory = vi.fn()
    expect(createErrorReporter(base, factory)).toBeNull()
    expect(factory).not.toHaveBeenCalled()
  })

  it('tags each error with the environment and the commit', () => {
    const client = { captureException: vi.fn(), shutdown: vi.fn(() => Promise.resolve()) }
    const reporter = createErrorReporter({ ...base, posthogToken: 'phc_test' }, () => client)
    const error = new Error('boom')
    reporter?.captureException(error, { source: 'request' })
    expect(client.captureException).toHaveBeenCalledWith(error, {
      distinctId: 'server',
      properties: { environment: 'test', release: 'abc123', source: 'request' },
    })
  })

  it('omits the release tag when the commit is unknown', () => {
    const client = { captureException: vi.fn(), shutdown: vi.fn(() => Promise.resolve()) }
    const reporter = createErrorReporter(
      { ...base, posthogToken: 'phc_test', sourceCommit: undefined },
      () => client,
    )
    reporter?.captureException(new Error('boom'))
    expect(client.captureException).toHaveBeenCalledWith(expect.any(Error), {
      distinctId: 'server',
      properties: { environment: 'test' },
    })
  })

  it('never throws when the client fails', async () => {
    const client = {
      captureException: vi.fn(() => {
        throw new Error('network')
      }),
      shutdown: vi.fn(() => Promise.resolve()),
    }
    const reporter = createErrorReporter({ ...base, posthogToken: 'phc_test' }, () => client)
    expect(() => reporter?.captureException(new Error('boom'))).not.toThrow()
    await reporter?.shutdown(10)
    expect(client.shutdown).toHaveBeenCalledWith(10)
  })

  it('passes the host to the client', () => {
    const factory = vi.fn(() => ({
      captureException: vi.fn(),
      shutdown: vi.fn(() => Promise.resolve()),
    }))
    createErrorReporter(
      { ...base, posthogToken: 'phc_test', posthogHost: 'https://ph.example.org' },
      factory,
    )
    expect(factory).toHaveBeenCalledWith('phc_test', 'https://ph.example.org')
  })
})

describe('installCrashCapture', () => {
  it('reports an uncaught exception, flushes and exits 1', async () => {
    const reporter = fakeReporter()
    const { proc, handlers, exit } = fakeProcess()
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    installCrashCapture(reporter, proc, 10)
    const error = new Error('uncaught')
    handlers.get('uncaughtException')?.(error)
    await vi.waitFor(() => {
      expect(exit).toHaveBeenCalledWith(1)
    })
    expect(reporter.captureException).toHaveBeenCalledWith(error, {
      source: 'process-crash',
      origin: 'uncaughtException',
    })
    expect(reporter.shutdown).toHaveBeenCalledWith(10)
  })

  it('reports an unhandled rejection once, even after a second crash', async () => {
    const reporter = fakeReporter()
    const { proc, handlers, exit } = fakeProcess()
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    installCrashCapture(reporter, proc, 10)
    handlers.get('unhandledRejection')?.('reason')
    handlers.get('uncaughtException')?.(new Error('second'))
    await vi.waitFor(() => {
      expect(exit).toHaveBeenCalledTimes(1)
    })
    expect(reporter.captureException).toHaveBeenCalledTimes(1)
  })

  it('still exits 1 without a reporter', async () => {
    const { proc, handlers, exit } = fakeProcess()
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    installCrashCapture(null, proc, 10)
    handlers.get('uncaughtException')?.(new Error('uncaught'))
    await vi.waitFor(() => {
      expect(exit).toHaveBeenCalledWith(1)
    })
  })
})

describe('request errors', () => {
  it('reports an error that the handler does not handle', async () => {
    const reporter = fakeReporter()
    const server = createServer(createHandler({ root: '/nonexistent', env: {}, reporter }))
    await new Promise<void>((done) => server.listen(0, done))
    const address = server.address()
    if (address === null || typeof address === 'string') throw new Error('No port')
    await fetch(`http://127.0.0.1:${String(address.port)}/%E0%A4%A`).catch(() => undefined)
    await new Promise<void>((done) => {
      server.close(() => {
        done()
      })
    })
    expect(reporter.captureException).toHaveBeenCalledWith(expect.any(URIError), {
      source: 'request',
    })
  })
})
