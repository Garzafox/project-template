# 0024. Outer loop: one watcher turns outside signals into issues

Status: accepted
Date: 2026-12-11

## Context

The inner loop is the owner, the orchestrator, the coding agents, the board and the pull requests. Outside signals reach it only when the owner carries them. A production error in PostHog is one example. The scheduled task `pr-sweeper` is the closest piece today. It checks open pull requests every 2 hours and starts fixer agents. It never merges.

## Decision

1. The outer loop is a set of watchers. A watcher reads an outside signal and files an issue.
2. One scheduled watcher serves all projects, like `pr-sweeper`.
3. Each project opts in with the file `.outer-loop.yml` in its repository. The file holds the PostHog project id and the caps. `docs/outer-loop.md` describes the format.
4. The first signal is PostHog error tracking. A new error or a spiking error becomes a Bug issue with the label `escaped`.
5. A later signal is an in-app "report a problem" form that writes to a Convex table.
6. The watcher files issues into a capped queue. Each project has a daily cap. Each run has a cost limit. The watcher never starts an agent. The orchestrator picks up the issues.
7. The watcher uses a read-only PostHog key that the owner creates. The key never enters a repository.

## Consequences

The inner loop gets real production data as context, not as control. The owner stops being the relay for errors. The caps stop a noisy error from flooding the board. The open questions are in `docs/outer-loop.md`: dedupe key, spike threshold, cap values and cost limit. The parent issue is #28.
