import { z } from './zod.ts'

const schema = z.object({
  VITE_CONVEX_URL: z.url().optional(),
  VITE_GIT_SHA: z.string().optional(),
  VITE_APP_ENV: z.string().optional(),
  VITE_PUBLIC_POSTHOG_PROJECT_TOKEN: z.string().optional(),
  VITE_PUBLIC_POSTHOG_HOST: z.url().optional(),
})

export type ClientEnv = Readonly<{
  convexUrl: string | undefined
  gitSha: string | undefined
  appEnv: string | undefined
  posthogToken: string | undefined
  posthogHost: string | undefined
}>

export class ClientEnvError extends Error {
  readonly issues: readonly string[]

  constructor(issues: readonly string[]) {
    super(['Invalid client environment:', ...issues.map((issue) => `- ${issue}`)].join('\n'))
    this.name = 'ClientEnvError'
    this.issues = issues
  }
}

export function parseClientEnv(source: Readonly<Record<string, unknown>>): ClientEnv {
  const present = Object.fromEntries(Object.entries(source).filter(([, value]) => value !== ''))
  const parsed = schema.safeParse(present)
  if (!parsed.success) {
    throw new ClientEnvError(
      parsed.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`),
    )
  }
  return Object.freeze({
    convexUrl: parsed.data.VITE_CONVEX_URL,
    gitSha: parsed.data.VITE_GIT_SHA,
    appEnv: parsed.data.VITE_APP_ENV,
    posthogToken: parsed.data.VITE_PUBLIC_POSTHOG_PROJECT_TOKEN,
    posthogHost: parsed.data.VITE_PUBLIC_POSTHOG_HOST,
  })
}

export const clientEnv = parseClientEnv(import.meta.env)
