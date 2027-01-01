# PRD — Ticket #343: seed options for `bun run test-app`

Branch: `t343-test-app-options`
Worktree: `/Users/nicktag/Code/Projects/Phase999/electron-app/.worktrees/t343`
Design: not needed. Only a developer command changes; nothing in the app's UI does.

## What
Two new options on `bun run test-app`:

- `--seed <file.json>` puts lanes and tickets on `test-board`
- `--no-agents` turns off everything that starts an agent on the copy by itself: Auto Run, Full auto, lane orchestrators and saved start requests. Starting the Lead orchestrator or clicking Resume by hand still opens one

## Who
Agents (and the user) testing a change in an isolated copy of the app.

## Problem
Agents set up copies with raw SQL: about 125 logged statements (`docs/api/db-query-audit.md`, A19–A22), with wrong column names and failed attempts. A setup that is wrong can also start real agents from copied tickets.

## How it works

### Seed file

```json
{
  "lanes": [
    { "name": "Dev", "fullAuto": true },
    { "name": "Review", "prompt": "Reply OK and stop." }
  ],
  "tickets": [
    {
      "title": "Running ticket",
      "lane": "Dev",
      "fullAuto": true,
      "pullRequest": { "url": "https://github.com/example/repo/pull/1", "state": "open" },
      "checklist": ["Plain item", { "text": "Done item", "done": true }],
      "agentRun": { "status": "running" }
    }
  ]
}
```

| Field | Rule |
|---|---|
| `lanes` | Optional, not empty when given. Replaces the default lanes, in file order. Left out: the app's default lanes (`createDefaultBoard`) |
| `lanes[].name` | Required. Unique, ignoring case. "No status" and the id `unassigned` are refused |
| `lanes[].prompt` | Optional. Missing or blank gets the harmless prompt |
| `lanes[].fullAuto` | Optional boolean, default false |
| `tickets` | Optional. Numbered from 1 in file order |
| `tickets[].title` | Required, not blank |
| `tickets[].lane` | Optional lane name (any case) or id. Left out: No status |
| `tickets[].pullRequest` | Optional. `url` must be http(s). `state` is one of `PULL_REQUEST_STATES`, default `open`. `merged` also sets the merge time to now |
| `tickets[].checklist` | Optional list of texts or `{ text, done }` |
| `tickets[].fullAuto` | Optional boolean, default false |
| `tickets[].agentRun` | Optional. `status` is required. Also allowed: `mode` (`headless` by default, or `terminal`), `output`, `agentId`, `sessionId`, `startedAt`, `terminalId`, `tabTitle` |

- Harmless prompt: `Test lane. Reply OK and stop. Do not read, change or run anything.` It applies to default lanes too. An agent started there is still a real, short session; `--no-agents` starts none
- At least one of `lanes` and `tickets` must be present
- Filled in for the run: `laneId` from the ticket's lane, `output` `''`, `at`, `startedAt`, and `succeeded` for a finished run

### A running run that stays running
The app rechecks runs marked `running` after load and every 60 seconds (`runsToInterrupt`, `src/shared/autoRun.ts`). A headless run is over if it started before the app did, so a seeded one with a past start time turns `interrupted` at once.

Default `startedAt` for a running run is therefore the seed time plus 60 seconds, later than the app's own start. Checked against `runsToInterrupt`:

| Run | Past start | Start 60 s ahead |
|---|---|---|
| `headless` | Interrupted at once | Still running after 10 hours |
| `terminal`, no real tab | Interrupted at once | Running for 45 minutes, then stale |

Limits for the docs: it holds for that one app instance, so restarting on the same copy interrupts it. An explicit past `startedAt` is kept as given and gets interrupted.

### `--no-agents`
Every lane on the copy gets runner None for Agent and Orchestrator, and saved start requests are cleared:

- Live lanes of every project (`swim_lanes`)
- Every stored workflow (`workflows.lanes_json`), including inactive and locked ones
- Projects with no saved lanes, `test-board` included: the default lanes are saved first, so they can carry None
- No status: gets its row where it is missing, on the board and in each stored workflow

With both options, the seed is written first, so seeded lanes are None too. Full auto flags stay as they are: with runner None they start nothing.

It sets the starting state. A tester who changes a lane's runner, or adds a lane, in the copy can start agents again.

### Order
1. Parse options; read and check the seed file
2. Build
3. Back up, point the scan folder at scratch, create `test-board`
4. Seed, then `--no-agents`
5. Start Electron

## Cases

| # | Case | Expected |
|---|---|---|
| 1 | Neither option | Same as today: no board row is created, no migration is run by the script, same output line |
| 2 | `--seed` or `--no-agents` with `--dev`, `--port`, `--ticket` | They combine |
| 3 | `--seed` without a value, or followed by another flag | One line, exit 1, before the build |
| 4 | File missing, invalid JSON, or not an object | One line naming the file, before the build |
| 5 | Unknown field at any level | One line with its path and the allowed fields, e.g. `tickets[0].lan` |
| 6 | Wrong type or value | One line with its path |
| 7 | Unknown lane on a ticket | One line with the lane and the known lanes |
| 8 | Duplicate lane names, or two names that give the same id | Refused, one line |
| 9 | Lane name with no letters or digits | Refused: it gives an empty id |
| 10 | Relative seed path | Resolved from the checkout's root, where `bun run` runs the script |
| 11 | Live or legacy user data path, or a symlink to one | Refused before the database is opened |
| 12 | Live database one schema behind the checkout | Works: the copy is opened with migrations on |
| 13 | Locked active workflow | Covered, and still locked afterwards |
| 14 | Switching to an inactive workflow in the copy | Its lanes and No status are None |
| 15 | First scan | `test-board` keeps lanes and tickets. The scan drops copied projects outside the scratch folder, as it does today |
| 16 | Seeding fails midway | One line, exit 1, Electron is not started. The scratch folder is removed |
| 17 | Ticket on a seeded Full auto lane | Nothing starts at launch; a move into such a lane starts its agent, unless `--no-agents` |

## Execution plan

1. `scripts/lib/test-seed.mjs` (new), two parts:
   - `readSeed(filePath)`: parses and checks, returns lanes and tickets ready to write. Needs no database, so it runs before the build
   - `seedTestBoard({ userData, projectPath, seed })` and `turnOffAgents({ userData, projectPath })`. Both resolve the real path and call `assertNotLiveUserData` first
2. Write through `StateRepository`, opened with migrations on: `upsertProject`, `createSwimLane`, `createTicket`. `openSqliteTracker` in `evals/trackers.ts` is the same pattern. Use status `active`, source `first-party`; a later scan keeps the status. Lane ids come from the name, as in `laneIdFromName` in `src/shared/board.ts` (export it)
3. `turnOffAgents`:
   - Repository: make sure the `test-board` project row exists, save default lanes where a project has none, and add the No status row with `updateSwimLane`. That call refuses a locked active workflow, so unlock with `setWorkflowLocked` and lock again
   - Then one SQL transaction on the copy for the runners and start requests. The repository can't do this part: `updateWorkflowLane` refuses runner fields on an inactive workflow. Keep each stored lane's order and other fields
   - Append a No status row to stored workflows without one, shaped like `newUnassignedLaneRow`
   - Count the lanes that are not None afterwards, and throw if any are left
4. `scripts/test-app.mjs`: parse the options, import `typescript-resolver.mjs` and the seed module only when an option needs them (as `scripts/pt.mjs` does), silence the SQLite experimental warning, print errors on one line
5. Tests in `scripts/test-app.test.mjs` or `scripts/lib/test-seed.test.mjs`:
   - Seed written and read back, including merged pull request, checklist and Full auto
   - Each refusal in cases 3–9 and 11
   - Default running run passes `runsToInterrupt` with an app start after the seed
   - Board survives `mergeScannedProjects` and a save
   - `turnOffAgents`: live, inactive, locked and lane-less boards, and start requests
6. `feature-map.md` 4.6: both options, one seed example, the limits of a running run
7. Check in the running app, window closed afterwards:
   - `--seed` with the example: cards show the run, pull request and checklist; still so after a scan and after two minutes
   - `--no-agents`: a lane's Auto Run is blocked with "Nothing runs in this lane", and a Full auto move starts nothing

## Done when
The ticket's acceptance criteria hold.

## Decisions
- No questions for the user: the ticket and the code settle every choice here
- One seed file, not a flag per field: a ticket with a checklist and a run doesn't fit on a command line
- `lanes` replaces the default lanes: the file then shows the whole board
- Check the seed before the build: a typo fails in a second instead of after a build
- Unknown fields are errors: wrong names are the problem this ticket fixes
- Default run mode is `headless`: it is the one that stays running
- No `description`, labels or waits in the seed: not asked for, and `bun run pt` sets them
- SQL for the runners: the repository has no call for inactive workflows, and adding one only for a test script is more code
- No status rows on the live lanes are added with SQL, not `updateSwimLane`: that call refuses a locked workflow, and plain SQL leaves the lock alone (In Development)
- Unknown command-line options are still ignored, as before: `--seed=file` and `--no-agent` do nothing (In Development)

## Checked while writing
On a scratch copy of the live database (67 projects, 61 without a stored workflow, schema 15 migrated to 16):
- Seeding through `StateRepository` works, with checklist, Full auto and run intact
- After the sweep, 556 live and 143 stored lanes were all None, and the SQL step changed no other field or the order
- 5 stored workflows have no No status row. After switching to one, No status had no runner set, hence the append in step 3. The append itself is not tested yet

## Out of scope
- Seeding `scale-test` or a Postgres copy
- New `pt` commands
- A new on/off switch for Auto Run in the app
