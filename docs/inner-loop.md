# Inner loop

The inner loop is the agents that work on the code. They turn an issue into a pull request and keep it green until it merges.
The outer loop watches the world outside the code and files issues. It is in `docs/outer-loop.md` (pull request #29 adds it). Issues from the outer loop enter this loop.

The owner is the bottleneck when an agent waits for the owner. This runbook lists each step that needs the owner. Every other step is for agents.

## Roles

| Role               | Who                                                          | Does                                                                                                                | Does not                                                                  |
| ------------------ | ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Owner              | The person                                                   | Decides. Does account, key, 2FA and owner-path steps. Merges owner-path pull requests.                              | Does not relay messages between agents.                                   |
| Voice orchestrator | The Claude session that talks with the owner (`converse`)    | Makes issues and board rows. Starts agents. Reads each agent report. Starts a babysitter for each red pull request. | Does not write feature code. Does not accept "done" while a check is red. |
| Coding agent       | A subagent with one issue                                    | Works in a worktree. Opens one pull request. Babysits it. Merges it when the merge rule allows.                     | Does not touch secrets. Does not push to a protected branch.              |
| `pr-sweeper`       | The scheduled task in `~/.claude/scheduled-tasks/pr-sweeper` | Finds broken pull requests. Starts fixer agents. Closes finished parent issues. Writes a run log.                   | Never merges.                                                             |

## Loop

```mermaid
flowchart TD
  OUT["Outer loop issue, or owner request"] --> ISSUE["Issue: type, diagram or table, one agent in one PR"]
  ISSUE --> ORCH["Orchestrator: board row in running, start agent"]
  ORCH --> AGENT["Coding agent: worktree, code, PR with Closes #n"]
  AGENT --> CI{"All checks green and every finding answered?"}
  CI -- "no, fix attempt 1 to 3" --> AGENT
  CI -- "no, 3 attempts used" --> OWN["Row to waiting, kind decide or step"]
  CI -- yes --> PATH{"Owner path changed?"}
  PATH -- no --> MERGE["Agent squash-merges"]
  PATH -- yes --> LABEL["Label owner-merge, row to waiting, kind merge"]
  LABEL --> OWNER["Owner merges"]
  MERGE --> DONE["Orchestrator moves the row to done"]
  OWNER --> DONE
  SWEEP["pr-sweeper every 30 minutes: conflict or red PR"] -.-> AGENT
```

## The 30-minute merge and conflict loop

The loop keeps every open pull request green and merged. `pr-sweeper` runs it.

Status on 2026-12-11: the task runs every 2 hours from 08:00 to 22:00 (`0 8-22/2 * * *`). This runbook sets 30 minutes as the target. The owner must change the schedule. No agent edits scheduled tasks.

Each run does these steps:

1. List open pull requests of the owner in `Garzafox` and `gggfox` that changed in the last 60 days.
2. Mark a pull request as broken when it has a conflict, a red check, or a review comment without a fix or a reply.
3. Skip a pull request that has the label `do-not-touch`, or a commit newer than 90 minutes with checks that still run.
4. Start one fixer agent for each broken pull request.
5. For a pull request with only owner-path findings: make sure it has the label `owner-merge`. Do not start a fixer.
6. Close each parent issue whose sub-issues are all closed.
7. Write the log to `~/Code/.code/history/YYYY/MM/DD/HHMM-pr-sweeper.md`.

Limits:

| Limit                                    | Value                                                                           |
| ---------------------------------------- | ------------------------------------------------------------------------------- |
| Agents at one time, all sources together | 12                                                                              |
| Pull requests that one run reads         | 100                                                                             |
| Fixer agents that one run starts         | 5                                                                               |
| Fix attempts for one pull request        | 3 (then the row goes to `waiting` and the owner decides)                        |
| Babysit time for one pull request        | 4 hours (then the agent reports and the sweeper picks it up in the next run)    |
| Local tests for each agent               | Only the changed files, `nice -n 10`, `--maxWorkers=2`. CI runs the full suite. |
| Merge queues                             | None. Do not add one (CI cost, owner decision 2026-12-05).                      |

A red check is never "not from this pull request". Fix it, or start a babysitter. A red `main` is a work item for an agent too.

## Agent brief

Copy this brief into the first prompt of each coding agent. It is the only copy. Other files link here.

### Approvals

The owner approved these actions for agents:

1. Create a worktree, commit, and push a feature branch.
2. Open a pull request, ready for review. Do not open a draft. Edit its description.
3. Create an issue and sub-issues.
4. Merge your own pull request when the merge rule below allows it.

An agent never does these actions:

1. Push to `main`, `staging` or `production`.
2. Use `--admin`, or change a ruleset or a branch protection, unless the owner relays a spoken approval.
3. Remove or add the label `owner-merge` to dodge a rule.
4. Read, print or write a secret value. A known helper script may pipe a secret if the value never shows.
5. Run commands against staging or production data.

### Steps

1. Read `CLAUDE.md` from `origin/main` (`git show origin/main:CLAUDE.md`). A stale local copy can forbid or allow the wrong thing.
2. Create the worktree only under `<repo>/.claude/worktrees/<name>`. Never create it as a sibling of the repo. Branch from `origin/main`.
3. Make one pull request for one issue. Write `Closes #<n>` in the description.
4. A bug fix adds a test that fails before the fix. Show the failing run in the description.
5. Run only the tests of the files you changed: `nice -n 10 pnpm vitest run <files> --maxWorkers=2`.
6. Write no code comment. Run the `potato-no-comments` skill on your diff.
7. Write commits, descriptions and reports in ASD-STE100 Simplified Technical English.
8. Babysit the pull request (see below).
9. Apply the merge rule (see below).

### Babysit

1. Watch the checks until all finish.
2. Fix each red check. Merge `origin/main` into the branch to fix a conflict.
3. After each push, read the `AI review` comment and each review comment. Fix each finding, or reply on the pull request with the reason.
4. Do not report "done" while a check is red or runs. Stay at most 4 hours and make at most 3 fix attempts. Then report what blocks you.
5. After your pull request merges, check the parent issue. If all sub-issues are closed and no work remains, close the parent with a comment that lists them.

### Merge rule

An agent may squash-merge its own pull request when all these conditions are true:

1. All checks are green.
2. Each finding of the `AI review` and each review comment has a fix or a reply.
3. No changed file is an owner path.
4. The pull request has no `owner-merge` label.

Run `gh pr merge <n> --squash --delete-branch`. Never use `--admin`. Never queue the pull request.
If a changed file is an owner path, add the label `owner-merge` and do not merge. Run the `potato-blast-radius` skill and put its summary in the description under "Blast radius".
Each repo lists its owner paths in `CLAUDE.md` and in `.github/CODEOWNERS`. Read the list from `origin/main`.

### Board rows

The board is at https://claude.ai/artifact/Ao4DYu6NG3hmE6wfpBZBCv. The schema is in `~/Code/.code/board/README.md`.

1. The orchestrator creates your row in the lane `running` before it starts you. It gives you the `doc_id`.
2. Update only your own row: `detail`, `updatedAt`, and `lane` (`running` or `waiting`). Always pass `if_version`. Read the row again if the version is wrong.
3. Set `lane` to `waiting` with `kind` `merge` when the pull request is green and waits for the owner. Use `decide` for a question and `step` for an owner action.
4. Never set `done`. Never touch another row. The orchestrator moves a row to `done` when you report.

### Report

Your report has: what changed, the issue and pull request links, the CI state and the merge state, and the owner steps.
Write each owner step as an exact command with an absolute path. Say on which machine it runs. Never put a secret value in the report.

## What needs the owner

| Need                                                      | Why an agent cannot do it                               |
| --------------------------------------------------------- | ------------------------------------------------------- |
| Create an account, a token or an API key                  | An account or a key is an identity. The owner makes it. |
| Enter a secret in a web form or a repo secret             | Agents never see secret values.                         |
| Two-factor authentication and verification codes          | Only the owner has the device.                          |
| Merge a pull request that has `owner-merge`               | The change touches an owner path.                       |
| Change a ruleset, a branch protection or a scheduled task | A security control that agents do not manage.           |
| Decide a design with the `question` label                 | The `grilling` step needs the owner.                    |
| Money: payments, plans and billing                        | Agents never move money.                                |

An agent that needs one of these items stops that item, puts it on the board as a `waiting` row, and continues with the other work.

## Owner paths

An owner path is a file that controls CI, secrets, access, deploys or the rules of the agents. The file `.github/CODEOWNERS` lists them. In this template they are:

1. `.github/workflows/`, `.github/actions/`, `.github/rulesets/`, `.github/CODEOWNERS`, `.github/dependabot.yml`
2. `CLAUDE.md`, `STANDARDS.md`
3. `.claude/hooks/`, `.claude/settings.json`
4. `eslint.config.js`, `eslint-rules/`, `tooling/lint-canaries/`, `tsconfig.json`, `vitest.config.ts`
5. `convex/schema.ts`, `convex/lib/functions.ts`, `convex/lib/publicAllowlist.ts`, `server/`, `docs/runbooks/`

A project that uses this template keeps its own list in `CLAUDE.md`.

## Where the other parts live

| Part                         | Path                                            |
| ---------------------------- | ----------------------------------------------- |
| Index of the loop files      | `~/Code/.code/LOOPS.md`                         |
| Board schema and CLI         | `~/Code/.code/board/README.md`                  |
| Sweeper task                 | `~/.claude/scheduled-tasks/pr-sweeper/SKILL.md` |
| Run logs                     | `~/Code/.code/history/YYYY/MM/DD/`              |
| Owner rules for all projects | `~/.claude/CLAUDE.md`                           |
