# #342 — Go backend 6/6: prompts, evals and docs use the API

**Development must not start until #341 is merged.** Order: #338 → #339 → #340 → #341 → #342. Design can go ahead now.

## Context

Slice 6 of 6 of #335 (Go backend API). Prompts stop telling agents to run `sqlite3` when the app is on the API, and the evals prove agents can work that way.

- PRD for this ticket: `docs/prd/t342-prompts-evals-docs-api.md` (same text as here)
- PRD for the whole backend: `docs/prd/t335-go-backend-api.md`
- Query audit and endpoint list: `docs/api/db-query-audit.md`
- Depends on: #341 (the backend setting and CLI path), and through it #339 (the CLI). Neither is built yet, so don't start In Development before #341 is merged

## Problem

Once the app can run on the API (#341), its prompts still tell agents to run `sqlite3` on the old file. That file still exists, so the commands succeed: agents read stale tickets, and their moves never reach the board.

## Who it's for

- **Ticket agents, lane orchestrators and the Lead orchestrator:** the commands in their prompts work on whichever backend the app is using.
- **The app's user:** nothing changes while the app is on SQLite, which stays the default.

## Prompts

- In API mode the builders emit CLI commands; in SQLite mode they emit today's `sqlite3` commands, unchanged. Both have tests.
- The app passes the CLI's quoted absolute path, the way it passes the database path today, because agents run in other repos. Today's path travels `app:database-path` → `store.databasePath` → `TicketPromptContext` and `OrchestratorPromptContext`; the CLI path follows the same route.
- Builders to change:
  - `src/shared/agents.ts`: `localNextLaneWriteLines` (P1)
  - `src/shared/orchestrator.ts`: `ticketStateSection` (P2), `warpTabSection` (P3), `headlessSection` (P4), `leadTicketStateSource` (P5)
- Saved prompts that use `{{database_path}}` keep working in SQLite mode. In API mode the token must not fill in the path of the stale file. It fills in a short "not live, use the CLI" placeholder, as it already does for a remote orchestrator.
- In API mode, every prompt for an agent on this Mac gets a line saying the SQLite file is not live and giving the CLI's path. Adding it always, not only when the prompt contains `sqlite3`, covers three cases a text check misses:
  - `Merge-Request/AgentPrompt.md` has a bare `SELECT` (P7) and no `sqlite3`
  - linked files that the agent opens itself
  - `sqlite3` instructions in a `CLAUDE.md`, which the app never sees
- Agents on SSH machines still can't reach the tracker, as today. They don't get the line.
- The user's global `CLAUDE.md` also teaches `sqlite3` edits. It is outside this repo, so this ticket proposes the replacement text in the PR and doesn't edit it.

### `SwimlaneAgentPrompt/` files

One file serves both backends, so a CLI command can't simply replace the SQL.
- The five `AgentOrchestratorPrompt.md` files (Idea, PRD, In-Development, Merge-Request, In-Dev-Env; P6): replace the query with `{{ticket_state}}`, which the app fills in for the current backend. In-Dev-Env also reads `version`, so P2's query needs that column.
- `Merge-Request/AgentPrompt.md` (P7): describe the read in words (the ticket's agent run, `sessionId` and `startedAt`) with no SQL. Ticket prompts have no `{{ticket_state}}` token.
- Change nothing else in those files.

## Evals

- Add an API mode to `evals/harness.ts`; keep the SQLite mode.
- Each run gets its own throwaway Postgres database, server and token, so it can't reach the real API.
- Count moves from `ticket_lane_visits` (E2) in API mode, not from the `eval_moves` trigger (C5). The first visit is the ticket's creation, so moves = visits − 1.
- The eval ticket number (9046) is set with fixture SQL (C7), not an endpoint.
- The stray-row guard (C9) also checks the real API when the app is set to use one, not only the real SQLite file.
- The eval preamble names the CLI in place of the database path, and `evals/README.md` shows the `--allowedTools` entry for the CLI.
- `behavioral/sync.eval.test.ts` (C10) reads the live lanes from whichever backend the app is set to use.

## Design

Needed. The Orchestrator prompt ⓘ tip describes `{{database_path}}` as "the shell-quoted path of the database the app opened" and `{{ticket_state}}` as "the read-only ticket query", and the first is wrong in API mode.

Design covers wording only, with no new controls or layout:
- The ⓘ tip text for `{{database_path}}` and `{{ticket_state}}`. One wording that is true on both backends is enough.
- The "SQLite file is not live" line and the `{{database_path}}` placeholder, which show wherever the app previews a prompt.
- The "Ticket DB (sqlite at the app's path)" line that `{{machine}}` fills in.

## Details (PRD lane, checked 2026-12-28 on `0800877`)

**Prompts**
- **Failed lookup:** `ensureDatabasePath` in `src/stores/projects.ts` swallows an error and leaves the path undefined, and `quotedTrackerDatabasePath` then falls back to the default SQLite path. In API mode that is the stale file. The app must know which backend it is on before it builds a prompt. If it can't find out, it stops the launch with the usual error notice, and boards still load.
- **Paths typed into saved prompts:** `withDatabasePathReplaced` swaps the default path and two older ones for the live path. In API mode it must swap them for the same placeholder as `{{database_path}}`. A path written any other way is covered only by the "not live" line.
- **`{{machine}}`:** `placementFacts` says "Ticket DB (sqlite at the app's path)" and whether ticket agents can write it. In API mode it must name the CLI instead.
- **`{{ticket_state}}` watches different tickets than P6:** P6 reads a fixed `{{ticket_numbers}}` list. The token reads tickets running in the lane plus `<FOLLOWED>`, which the orchestrator fills in. Before swapping, check that the rest of each file still makes sense, that it says what `<FOLLOWED>` is, and that tokens are filled when the file is attached as additional context.
- **SSH:** a remote orchestrator keeps "not reachable from <host>" on both backends.

**Evals**
- The agent under test must reach the throwaway server without being told a URL or token. The simplest way is to pass a small wrapper script as the CLI path, which sets the sandbox's config and runs the real CLI.
- `EVAL_EXTRA_ARGS` is split on spaces, so the CLI's path in the sandbox must not contain any.
- The judge's evidence lists moves as `from → to`. Build that from consecutive visits, in order.
- With no Postgres, API-mode evals stop with a clear message. They don't fall back to SQLite.

**Tools that stay on SQLite**
- `scripts/test-app.mjs` and `scripts/scale-test.mjs` copy the live SQLite file, which is stale in API mode. This ticket doesn't change them; the README says so.
- The user's `close-tabs` skill also uses the tracker's SQLite file. It is outside this repo, so list it in the PR next to the `CLAUDE.md` text and don't edit it.

## Notes

- Rows P1–P7 of the audit list every prompt that contains SQL, and C5, C7–C10 every eval query.
- 20 lanes across 4 boards (electron-app, Space-Tag-App, P999-Web, syzr; 5 each) store a filled-in orchestrator prompt with `sqlite3` in it. Checked again on 2026-12-28. Changing the builders or the files does not update them, so they rely on the added line.
- `default_agent_orchestrator_prompt` has no `sqlite3` in it.
- After the merge, the live Merge Request Review lane still holds the old P7 text until it is re-saved. `sync.eval.test.ts` fails until then.

## Acceptance criteria

- [ ] In API mode, no command the app builds uses `sqlite3`
- [ ] In SQLite mode, the commands the app builds are the same as today, apart from the added `version` column
- [ ] In API mode, every prompt for a local agent has the "SQLite file is not live" line; SQLite-mode and SSH prompts don't
- [ ] In API mode, `{{database_path}}` never fills in a usable database path
- [ ] In API mode, a saved prompt with the default or an older database path typed in gets the placeholder instead
- [ ] If the app can't tell which backend it is on, no agent or orchestrator starts, and an error notice says why
- [ ] In API mode, `{{machine}}` doesn't mention SQLite
- [ ] The ⓘ tip text for `{{database_path}}` and `{{ticket_state}}` is true on both backends and matches the design
- [ ] No file in `SwimlaneAgentPrompt/` contains SQL
- [ ] The behavioral evals pass in API mode, with the harness reading results through Postgres or the API
- [ ] An eval run in API mode leaves no rows in the real SQLite file or the real API
- [ ] The PR contains replacement text for the tracker section of the global `CLAUDE.md` and names the `close-tabs` skill
- [ ] `feature-map.md` section 4.2, `docs/storage-seam.md`, `evals/README.md` and the README are updated
- [ ] `bun run test`, `bun run typecheck` and `go test ./...` pass, with Postgres in Docker

## Out of scope

- The server, the CLI and the backend setting (#338–#341)
- Rewriting the 20 saved lane prompts
- Letting agents on SSH machines reach the tracker
- Editing the global `CLAUDE.md` or the `close-tabs` skill
- Moving `test-app.mjs` and `scale-test.mjs` to the API

## Branch / worktree

- Branch: `t342-go-backend-6` (docs only so far; merge `origin/main` before starting)
- Worktree: `/Users/nicktag/Code/Projects/Phase999/electron-app/.worktrees/t342`

## Design result (Design lane, 2026-12-28)

Mock: `Design/t342-prompt-wording-api.html`, attached as "Design 1". Use this wording exactly.

- **ⓘ tip, `{{database_path}}`:** the shell-quoted path of the app's SQLite database, or a note in its place when that file isn't live or can't be reached
- **ⓘ tip, `{{ticket_state}}`:** the Ticket state section: the read-only command that lists the watched tickets, or a note when the orchestrator's machine can't reach them
- **"Not live" lines** (API mode, agents on this Mac only). They go right after the `Project` / `Project id` lines in lane and Lead orchestrator prompts, and right after the ticket details in ticket prompts:

  ```
  Ticket tracker: use its CLI at '<cli path>' (--help lists the commands). The SQLite file is not live: reads from phase999.sqlite are out of date and writes to it are lost.
  Never run sqlite3 on it, even where this prompt, a linked file or a CLAUDE.md says to. Do the same step with the CLI.
  Rules here about the ticket database, such as read-only, apply to the CLI too.
  ```

- **`{{database_path}}` in API mode, and typed-in default or older paths:** `<ticket DB not live: use the tracker CLI>`. A shell reads it as a missing file, so the old command fails. An orchestrator on an SSH machine keeps `<ticket DB not reachable from <host>>`.
- **`{{machine}}` in API mode:** two lines change, SQLite mode keeps today's text
  - `Ticket tracker (its CLI, on the user's Mac): reachable` (or `not reachable from <host>`)
  - `Ticket agents can write to the ticket tracker: yes` (or `no`)
- **Error notice when the backend is unknown:** `Agent not started: could not check where this app stores its tickets: <reason>`. Start it with what didn't start: Agent, Orchestrator, Headless orchestrator or Lead orchestrator.

The "not live" lines contain the word `sqlite3`, so a test for "no command uses `sqlite3`" has to check the commands, not the whole prompt. The lines also need `--help` in the Go CLI, which `pt` has today.

## Open questions

- Who moves #342 to In Development once #341 is merged? The design is done, and the ticket is held in Design until then
