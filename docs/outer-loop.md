# Outer loop

The outer loop watches the outside world. It turns a signal into an issue. The inner loop works on the issue. See `docs/adr/0024-outer-loop.md` for the decision.

## The two loops

```mermaid
flowchart LR
  subgraph OUTER["Outer loop"]
    PH["PostHog error tracking"] --> W["Watcher (scheduled task)"]
    RP["Problem report form (later)"] -.-> W
    W -->|"capped queue, label escaped"| GH["GitHub issues"]
  end
  subgraph INNER["Inner loop"]
    ORCH["Orchestrator"] --> A["Coding agents"] --> PR["Pull requests"]
    OWN["Owner"] --- ORCH
  end
  GH -->|"context, not control"| ORCH
```

| Loop  | Actors                                                | Output                    |
| ----- | ----------------------------------------------------- | ------------------------- |
| Inner | The owner, the orchestrator, coding agents, the board | Verified pull requests    |
| Outer | Watchers, for example the PostHog watcher             | Issues for the inner loop |

## Rules for a watcher

1. A watcher files an issue. It never starts an agent.
2. Each issue has a visual: a Mermaid diagram or a table.
3. A Bug that comes from production has the label `escaped`.
4. Each queue and each run has an explicit limit. A missing limit is a bug.
5. A watcher never writes a secret or personal data into an issue.
6. A watcher uses a read-only key that the owner creates.

## Signals

| Signal                       | Status | Result                                          |
| ---------------------------- | ------ | ----------------------------------------------- |
| PostHog error tracking       | First  | A new or spiking error becomes a Bug issue.     |
| Problem report form (Convex) | Later  | A report becomes an issue. Issue #27 tracks it. |

## Per-project config

A project opts in with `.outer-loop.yml` in the root of its repository. The watcher reads the file from the default branch.

| Key                    | Meaning                                          |
| ---------------------- | ------------------------------------------------ |
| `version`              | Format version. The value is `1`.                |
| `posthog.project_id`   | The PostHog project id of the project.           |
| `posthog.environments` | The environments to read. Example: `production`. |
| `caps.issues_per_day`  | Maximum new issues for this project each day.    |
| `caps.open_issues`     | Stop when this many watcher issues are open.     |
| `spike.min_events`     | Event count that makes an error a spike.         |
| `spike.window_hours`   | Hours in which the events are counted.           |

The file in the root of this template is an example. Copy it and set the real values.

## Open questions

The parent issue #28 tracks these questions. The owner answers them before the watcher is built (issue #26).

| Question                | Note                                                                  |
| ----------------------- | --------------------------------------------------------------------- |
| Dedupe key for an error | PostHog issue id, or a hash of type and top frame.                    |
| Spike threshold         | The example config uses 20 events in 1 hour.                          |
| Daily cap per project   | The example config uses 3 issues.                                     |
| Where the config lives  | This design says each repository. A central file is the other choice. |
| How a project opts in   | This design says the file exists.                                     |
| Cost limit              | Maximum PostHog and GitHub API calls for each run.                    |
