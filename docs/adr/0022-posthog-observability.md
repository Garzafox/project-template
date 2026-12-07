# 0022. PostHog observability, off without a key

Status: accepted
Date: 2026-12-06

## Context

The template served `/healthz` only. A project had no error tracking, no web vitals and no alert. A template that needs an outside account cannot run on day one.

## Decision

1. The browser loads `posthog-js` with a dynamic import. It loads only when `VITE_PUBLIC_POSTHOG_PROJECT_TOKEN` is set. Without the token, no code loads and no request leaves the browser.
2. The server uses `posthog-node` through `server/monitoring.ts`. It reports an error that the request handler does not handle. It reports an uncaught exception and an unhandled rejection, flushes, and exits with code 1. Without the token, the reporter is `null`.
3. Each report carries `environment` and `release`. A web vitals event also carries `ssr`. The template has no server rendering, so the value is `false`. Projects with server rendering set it to `true` on the server.
4. The browser keeps session recording, autocapture, heatmaps and surveys off. It masks text and keeps the person profile anonymous. A project turns on more only with a consent banner and an ADR.
5. The CSP allows the PostHog origin and its assets origin only when the token exists (`server/headers.ts`).
6. The token is a public project token. It only sends events. Never put a personal API key in an env variable that starts with `VITE_`.
7. `docs/runbooks/alerts.md` describes the alert on exceptions per hour.

## Consequences

A project gets error tracking by setting two variables. A test proves the no-op and the error capture. A project that uses another vendor replaces `src/global/monitoring.ts` and `server/monitoring.ts` and keeps the same two exports.
