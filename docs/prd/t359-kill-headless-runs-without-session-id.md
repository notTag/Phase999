# PRD — #359 Kill agent for headless runs without a session id

Branch `t359-stop-button-for` · worktree `.worktrees/t359`

## Verdicts
- PRD: needed. It changes when agents stop, and leaves behaviour choices open
- Design: needed. Kill agent appears on runs that don't show it today, and its confirmation text changes
- Next lane: Design (Next Lane rule 1)

## What we're building
■ Kill agent on every running headless agent run, including agents that can't resume (Codex, Hermes, opencode). The app gives those runs its own run id and ends the process it started.

## Who it's for
Anyone running ticket agents headless with an agent other than Claude Code.

## Problem it solves
Kill agent needs a session id, and only agents that can resume get one. A headless Codex, Hermes or opencode run can't be stopped: it ends by itself or at the 30-minute limit. × in the open sessions list refuses it too.

## How it should work
1. Starting a headless agent run without a session id saves a `runId` (UUID v4) on the ticket's run and sends it with the launch. Runs with a session id get no `runId` and keep today's path
2. Kill agent shows in the ticket modal and the card's right-click menu while that run is marked running. Same confirmation, "Killing…" and "Stopping agent…" states as today
3. Confirming ends the agent's process and everything it started: TERM, 3 seconds, KILL to survivors, check again (`endProcesses`)
4. The run is saved `interrupted`. No retry, no lane move. ▶ Run starts it over; ⏯ Resume stays hidden
5. If it can't be ended, the run stays marked running and the error gives the reason

### What the main process answers
| State of the run id | Outcome | Ticket |
|---|---|---|
| Running on this Mac, all processes gone after the signals | `killed` | `interrupted` |
| Running on this Mac, something survives KILL | `failed`, `isStillRunning` | Still running, error names the pids |
| Running on a remote machine | `failed`, nothing signalled, ssh left open | Still running, error says why |
| Not started yet (worktree or remote setup under way) | `not-found`, and the id is refused if its launch arrives later | `interrupted`, agent never starts |
| Already finished | `not-found` | `interrupted`, or the finished result if that saves last |
| Main process exited, but something it started still holds its output | `failed` | Still running, error says it can't be traced |
| Started before the app last opened | Not asked: the window answers `failed` | Still running, until the existing run check marks it `interrupted` |
| Started from another running copy of the app | Not asked: the window answers `failed` | Still running, error says to kill it there |

### Text
Final wording, set by Design.
- Confirmation, no session id: "Stops this ticket's agent and everything it started. Lane orchestrators and other tickets' agents keep running. The run is saved as interrupted; Run starts it again."
- Saved output, no session id: "Killed from Phase999. Run starts it again."
- Saved output when such a run is interrupted: "The agent ended before the run finished. Run starts it again."
- Remote: "Couldn't kill the agent on #N: Phase999 can't end <agent> runs on <machine> yet. The run is still marked running." (`killFailureNotice` adds the start and end)
- Started before the app last opened: reason "it started before Phase999 was last opened, so its process is no longer tracked"
- Text for runs with a session id, and for scripts, doesn't change

## Design
Mock: `Design/t359-kill-headless-runs.html`, 6 frames on the app's real CSS. Attached to the ticket as "Design 1". Stitch timed out with no screen.

- No new CSS, component or icon. Button, menu entry, confirmation and toasts are the existing ones
- **Ticket modal:** ■ Kill agent, then "Agent running · headless" with the green dot. While killing: "Killing…" disabled, "Stopping agent…" with the amber dot
- **Right-click menu:** "Kill agent" last, "Killing agent…" disabled while it runs
- **After the kill:** the output box says "Killed from Phase999. Run starts it again." No ⏯ Resume in the footer
- **Confirmation:** the same dialog with the new effect line. Focus stays on Cancel
- **Errors:** the existing red toast, which stays until dismissed. Kill agent is available again behind it
- **Remote runs:** the button looks the same as for local runs. The error explains it after confirming
- Rendered in Solarized Light, the confirmation in Solarized Dark too. Not checked: the running app, other themes

## Requirements
- R1: `runTicketAgent` in `src/stores/agentRuns.ts` sets `runId` only when the run has no session id. This one place covers Run, direct Auto Run and the headless start queue. `runner` stays unset, so `isScriptRun` stays false
- R2: `canEndRunProcess` is true for a headless run with a `runId` (agent or script) or any run with a `sessionId`
- R3: `ticket:run-agent` accepts an optional `runId` and refuses one that isn't a UUID. Pass it through `bridgeApi.ts`, `preload.cts`, `webBridge.ts` and `phase999Api.ts`, as the last argument
- R4: New channel `agent:stop-headless-run` with `{ runId }`, shaped like `script:stop`: UUID check, returns `AgentSessionKill`. Add it to the channel list in `bridgeApi.ts` and to both bridges
- R5: `electron/agentRun.ts` keys its run map by `sessionId ?? runId` and records whether the run is remote
- R6: Ending a local run signals the child and all its descendants, found from `ps -axo pid=,ppid=`. Remember every pid seen, because a child whose parent has exited no longer traces back to the run. Reuse `endProcesses`
- R7: A run id killed before its launch arrives is remembered, and `runAgentHeadlessWithRetry` returns `killed: true` for it without starting anything
- R8: The run's result waits for the kill, as `sessionKilled` does now, so a killed run is never saved as failed or succeeded
- R9: `endRunProcess` routes scripts to `stopLaneScript`, runs with a session id to `killTicketAgentRun` and runs with only a `runId` to the new call
- R10: In `endTicketAgentRun`, a failed kill of a run with only a `runId` has cause `other` unless `isStillRunning`. Today's remote default, `machine-silent`, would make × say the machine didn't answer
- R11: Killed and interrupted output mention Resume only when the run has a session id
- R12: `feature-map.md`: remove the "Background agent runs can't be cancelled" quirk, and update the Kill agent entry and the open sessions entry

## Cases
- **Two headless Codex runs on different tickets:** only the chosen run's process tree ends
- **The CLI is a wrapper script** (Hermes here is a shell script): the real agent under it ends too
- **A command the agent started is in its own process group:** it still ends, because the search goes by parent, not by group
- **A process detached and left behind before the kill:** not found, not ended. Same as Claude Code today
- **The agent ignores TERM:** KILL after 3 seconds
- **The agent exits with code 0 on TERM:** saved `interrupted`, not succeeded, and the ticket doesn't move
- **Kill while the worktree is being made:** the agent never starts and its queue slot is freed
- **Kill between the launch being sent and the process starting:** R7 stops it from starting, on this Mac or remotely
- **The run finishes while the confirmation is open:** the ticket is no longer running, so confirming does nothing (`hasKillableAgentRun` guard)
- **The run finishes as the kill is sent:** `not-found`, no error
- **Double click:** the `agentKilling` guard ignores the second
- **The window was reloaded mid-run (#241):** the main process still has the run, so Kill agent ends it, or clears it if it already finished
- **Ticket moved to another lane while running:** Kill agent works as it does for Claude Code, and the lane doesn't change
- **× in the open sessions list:** now ends these runs, with the same outcomes
- **A run with neither id** (saved by an older version): no Kill agent, and × keeps its current refusal
- **Several tickets selected:** no Kill agent in the right-click menu, as today
- **Terminal-tab run without a session id:** no Kill agent, as today
- **Scripts and Claude Code runs:** unchanged

## Execution plan
1. Merge `origin/main` into the branch first: #463 changed `ipcHandlers.ts`, `bridgeApi.ts` and `feature-map.md`
2. Main process: R5 to R8 in `electron/agentRun.ts`. Put the process-tree lookup beside `sessionPids` in `electron/agentSessionKill.ts`. Keep `execFile`; no change to how agents launch
3. Channel and bridges: R3, R4
4. Shared and store: R1, R2, R9 to R11, including the check for runs started before the app, using `appStartedAt()`
5. Confirmation text in `src/views/BoardView.vue` (`stopRunText`), by whether the run has a session id
6. Tests, `feature-map.md`, then the check in the running app
7. PR. State that remote runs are only reported, not ended

## Tests
- `src/shared/tickets.test.ts`: "a headless agent with only a run id" flips to killable. A terminal run with only a run id stays not killable
- `electron/agentSessionKill.test.ts`: the tree includes grandchildren and excludes unrelated processes
- `electron/agentRun.test.ts`, with real processes:
  - Of two runs, only the killed one ends
  - A child process that ignores TERM is force-killed
  - Result is `killed`, with one attempt
  - A run id killed before launch never starts
  - A remote run returns `failed` and its ssh process keeps running
- `electron/ipcHandlers.test.ts`: bad run ids are refused on both channels
- `src/stores/agentRuns.test.ts`:
  - `runId` is saved only without a session id
  - Killed → `interrupted`, lane unchanged, output doesn't mention Resume
  - Failed → still running, with the reason
  - Started before the app → failed, no call made
- `src/stores/headlessStartQueue.test.ts`: a Codex run killed while its worktree is made is never sent
- `src/stores/closeSession.test.ts`: × ends a run with only a run id. A remote one shows the real reason, not "didn't answer"
- In a test window named for ticket #359: start a headless Codex run, kill it from the modal, check its process is gone and ⏯ Resume is hidden. Repeat from the right-click menu. Close the window after

## Acceptance criteria
- [ ] A running headless Codex, Hermes or opencode run shows ■ Kill agent in the ticket modal and the right-click menu, with a confirmation
- [ ] Confirming ends that run's processes, including ones that ignore TERM, and no other ticket's
- [ ] The run is saved `interrupted`, isn't retried and doesn't move the ticket
- [ ] If it can't be ended, the run stays marked running and the error says why
- [ ] A remote run is never reported as killed when only the ssh connection could be closed
- [ ] No text offers Resume for these runs, and ⏯ Resume stays hidden
- [ ] Claude Code runs and scripts behave as before
- [ ] `feature-map.md` is updated

## Out of scope
- Ending the agent on a remote machine for real
- Terminal-tab runs without a session id
- Stop controls in the Open Tab modal and for orchestrators: #427, #385
- Saving a result the window missed: #241
- Ending headless agents when the app quits, and the 30-minute limit reaching only the CLI's own process

## Decisions
- Kill agent stays visible on remote runs and explains why it can't end them: the ticket asks for it on every running headless run
- No real remote kill: the remote command carries no id to search for, and adding one raises the estimate to 3 points. Backlog ticket #388 asks for the same feature including ssh. This ticket covers its local half, so #388 should be cut down to the ssh part once this merges
- Signal the process tree, not only the child. Tested on this Mac with a wrapper, a child that ignores TERM and a grandchild in its own process group: signalling only the child left 2 of 3 running after KILL; signalling the tree left none
- Process tree instead of a process group: it reaches processes in their own group, and agents keep launching through `execFile`, so its 30-minute limit and output cap stay as they are
- A separate channel instead of a second id on `agent:kill-ticket-run`: that one searches by session id and stays untouched
- No run id on runs with a session id: Claude Code runs must work as they do now
- Interrupted output is corrected along with killed output: both wrongly offer Resume, and they share one helper

By the Design agent, 2026-12-31:
- "Run starts it again" instead of "starts over": scripts and runs killed before they start already say that, and "starts over" only makes sense next to Resume
- "can't end <agent> runs" instead of "a <agent> run": "a opencode run" would be wrong
- No change to `Design/DESIGN.md`: nothing in the design system changes
- The dialog's muted text stays as it is: every confirmation shares it

By the Merge Request Review agent, 2026-12-31, from the code review:
- Once a run has been signalled its result is saved as killed, even if the kill reports `failed`: the agent may exit 0 on TERM and would otherwise move the ticket
- Processes are matched by pid and start time, so a second kill can use the pids from the first without hitting a reused one
- The run saves the start time of the app that launched it (`appStartedAt`): the app and `bun run web` share tickets but not processes, and an unknown run id looked like "not started yet"

## Open questions
None
