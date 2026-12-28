# PRD — #378 A closed agent tab still shows as running

Branch `t378-potential-bug-go` · worktree `.worktrees/t378`

## Verdicts
- PRD required: yes. The fix changes how every terminal run is judged finished, and a wrong answer marks a live agent as ended
- Design: Not needed. Existing controls start showing the correct state; no new or changed UI
- Next lane: In Development (Next Lane rule 2)

## What we're building
A process check that decides whether a local terminal agent is still running, used by the existing 60 s run check and after a failed Go to tab.

## Who it's for
Anyone running ticket agents in terminal tabs, above all with Auto Run, where the orchestrator closes finished tabs.

## Problem it solves
After a tab closes, its ticket can show "■ Kill agent" and "Agent running · terminal" for up to 45 minutes, while "↗ Go to tab" says the tab is gone. A ticket still in the run's lane also counts as running there, which blocks actions on it.

Seen on the live board on 2026-12-28 at 20:35 UTC: 12 runs were marked running and 7 of them (#339, #340, #341, #342, #362, #370, #372) had no process with their session id.

## Root cause
- Kill agent and the running label read the saved `agentRun.status`; Go to tab looks for the tab live
- `terminal:tabs-alive` answers `unknown` for a missing Ghostty or iTerm2 title, because agents can rename their tab (`missingTitleMeansGone`)
- `runIsOver` (`src/shared/autoRun.ts`) ends an `unknown` run only after `STALE_RUN_MS` (45 min). A `gone` run started since the app launched waits just as long

## How it should work

### Which runs get the process check
Runs with `mode: 'terminal'`, a `sessionId` and no `host`. All others keep today's rules: headless, remote, and agents without a session id (Hermes keeps its own 60 s exit rule).

### Decision
| Session process | Run age | Result |
|---|---|---|
| Found | Any | Running, whatever the tab title or exit marker says |
| Missing | 3 min or less | Running: the tab may still be opening |
| Missing | Over 3 min | Over, even if a tab with that title is still open |
| Process list unreadable | Any | Today's title and 45-minute rules |

Age counts from `launchedAt`, saved when the launch finishes and reset by Resume, so a slow launch or a resumed run gets a full grace period. A run without it keeps today's rules.

An ended run is recorded as today: `succeeded` if the ticket left the run's lane, otherwise `interrupted` with Resume offered and the "Full auto paused" notice when it applies.

### When it runs
- At app start and every 60 s, as now
- Right after Go to tab finds no tab, from the ticket modal and from both Open Tab modals (board and Dashboard). The existing "no longer open" message stays

## Requirements
- R1: Main process reports, for a list of session ids, whether each has a process. Read `ps` once per check, not once per ticket, and reuse `sessionPids` and `localProcessHost` from `electron/agentSessionKill.ts`
- R2: Match with the session and resume words of every configured agent, including custom ones: `availableAgents` with the saved agents. `agent:kill-ticket-run` passes `{}`, which covers built-ins only; copying that would mark live custom agents as ended
- R3: A failed `ps` must be reported as unreadable, never as "no processes"
- R4: Validate session ids with `isUuid` at the IPC boundary
- R5: `runIsOver` applies the table above, so `runsToInterrupt` and `runsToCloseOut` both get it. Add a named 3-minute grace constant beside `STALE_RUN_MS`
- R6: A Go to tab miss triggers `reconcileAgentRuns`. Put it where all three callers pass through (`focusAgentTab`), not in each modal
- R7: Keep the `isSameRun` guard, so a run restarted during the check is left alone

## Acceptance criteria
- [ ] Closing a local agent's tab clears Kill agent and Agent running at the next 60 s check once the run is over 3 minutes old
- [ ] The run ends as `succeeded` if the ticket left its lane, otherwise `interrupted` with Resume
- [ ] A Go to tab miss checks the run at once; a run past the grace period clears without waiting for the timer
- [ ] A live agent whose tab was renamed stays running past 45 minutes
- [ ] A tab that is still opening is not marked ended
- [ ] A live custom agent with session args is not marked ended
- [ ] Works in Ghostty, iTerm2, Terminal and Warp
- [ ] Remote, headless and no-session-id runs behave as before

## Tests
- `agentSession.test.ts`: each row of the decision table, for both `runsToInterrupt` and `runsToCloseOut`; remote and no-session-id runs unchanged
- `agentRuns.test.ts`: a run with no process is ended; an unreadable process list falls back to title liveness
- Main process: several session ids answered from one `ps` read, a custom agent's args, `ps` failure
- `focusAgentTab`: a miss triggers the check; a successful focus does not
- Manual, in a test window named for ticket #378: close a Ghostty tab, confirm the ticket clears, then close the window

## Out of scope
- Remote runs and agents without a session id
- An agent that finished but whose tab is still open: its process is alive, so it still shows as running
- What Kill agent records when the process is already gone
