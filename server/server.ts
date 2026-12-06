import { createServer } from 'node:http'
import { resolve } from 'node:path'
import { EnvConfigError, loadServerConfig, type ServerConfig } from './config.ts'
import { createHandler } from './handler.ts'
import { createErrorReporter, installCrashCapture } from './monitoring.ts'

function loadOrExit(): ServerConfig {
  try {
    return loadServerConfig()
  } catch (error) {
    if (error instanceof EnvConfigError) {
      console.error(error.message)
      process.exit(1)
    }
    throw error
  }
}

const config = loadOrExit()
const root = resolve('dist')
const env = {
  SOURCE_COMMIT: config.sourceCommit,
  APP_ENV: config.appEnv,
  VITE_CONVEX_URL: config.convexUrl,
  VITE_PUBLIC_POSTHOG_PROJECT_TOKEN: config.posthogToken,
  VITE_PUBLIC_POSTHOG_HOST: config.posthogHost,
}
const reporter = createErrorReporter(config)
installCrashCapture(reporter)

createServer(createHandler({ root, env, reporter })).listen(config.port, () => {
  console.log(JSON.stringify({ event: 'server_started', port: config.port }))
})
