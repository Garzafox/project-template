# Runbook: alerts

Status: ready for use. The owner does the account steps once for each project.

## What reports

| Source  | What it sends                                      | Where the code is          |
| ------- | -------------------------------------------------- | -------------------------- |
| Browser | Unhandled errors, unhandled rejections, web vitals | `src/global/monitoring.ts` |
| Server  | Unhandled request errors, process crashes          | `server/monitoring.ts`     |
| Uptime  | `/healthz` answers 200                             | `server/handler.ts`        |

Each event has the properties `environment` and `release`. Use them in each filter.

## Set up the alert on exceptions

1. Create a PostHog project. Use one project for all environments of the app.
2. Copy the project token. It starts with `phc_`.
3. Set `VITE_PUBLIC_POSTHOG_PROJECT_TOKEN` at build time and at run time. Set `VITE_PUBLIC_POSTHOG_HOST` if the project is not on the US cloud. Set `VITE_APP_ENV` to `staging` or `production`.
4. Open the PostHog project. Create an insight that counts `$exception` events by hour. Filter on `environment = production`.
5. Add an alert to the insight. Check it each hour. Notify when the count goes over the threshold that the team chooses.
6. Add two subscribers. One inbox on holiday must not silence the alert. Each subscriber must be a member of the PostHog organization.
7. Throw a test error on staging. Check that the event shows in PostHog and that the alert mail arrives.

## Set up the uptime alert

1. Create an HTTP monitor in an uptime service that runs outside the host. Use the URL `https://<host>/healthz`.
2. Set the interval to 5 minutes.
3. Add the same two contacts as for the exception alert.

## Respond to an alert

1. Open the event in PostHog. Read `release` to find the commit.
2. If the cause is one feature, use its kill switch. See `docs/runbooks/rollback.md`.
3. If the release broke the site, roll back. See `docs/runbooks/rollback.md`.
4. Open an issue. Add a test that would have caught the error.

## Privacy

1. Never send personal data in an event property.
2. Report an error with an id, not with an email or a name.
3. The scrub rules of `convex/lib/wideEvent.ts` apply to server logs. They do not apply to PostHog. Review each custom event.
