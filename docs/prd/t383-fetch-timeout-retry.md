# PRD — #383 Auto Run fails when the fetch from origin times out

Branch `t383-auto-run-err` · worktree `/Users/nicktag/Code/Projects/Phase999/electron-app/.worktrees/t383`

## What we're building
Auto Run's fetch from origin gets a second try when it hits the 60-second time limit. If the second try also times out, the error toast says so in plain words.

## Who it's for
Anyone who uses Auto Run with worktrees, on this Mac or on an SSH machine. It matters most with Full auto, where nobody is watching to move the ticket again.

## Problem it solves
One hung connection stops the run: no worktree and no agent. The toast shows only `Command failed: git -C … fetch --quiet --prune origin`, so the user can't tell what went wrong or what to do.

## Design
Needed. The text of the error toast changes. The toast itself, its layout and its behavior stay as they are, so Design only has to settle the wording.

## What the code does today
- Every Auto Run that uses worktrees goes through `freshMainRef` → `fetchOrigin` in `electron/ticketWorktree.ts`, including headless runs (`lane:prepare-worktrees`)
- `fetchOrigin` retries only ref-lock races (#277). A timeout fails at once
- SSH machines take the same path: `prepareRemoteRun` → `prepareTicketWorktrees`, with the same 60-second default (`GIT_TIMEOUT_MS`) in `remoteShell`. A fix in `fetchOrigin` covers them too

Tested with a fake ssh that hangs, on a throwaway repo:
- A fetch killed by the time limit rejects with `killed: true`, `signal: 'SIGTERM'`, `code: null`
- Its stderr can hold text: a warning printed before the hang is kept. So an empty stderr is not a safe test for a timeout
- No top-level `.lock` files were left in `.git`
- The fake ssh process kept running after git was killed. Whether real ssh does the same wasn't tested

The original failure wasn't captured, so a timeout is still the likely cause, not a proven one.

## How it should work
All in `fetchOrigin`:

1. Treat a fetch as timed out when the error has `killed === true` and `signal === 'SIGTERM'`. Don't look at stderr for this
2. On the first timeout, fetch again at once, with the same 60-second limit
3. On the second timeout, fail with: `Could not fetch origin — git got no answer within 60 seconds. Check your connection and try again.` This is the proposed wording; Design has the final say. Take the number of seconds from `GIT_TIMEOUT_MS`
4. Count timeout retries and ref-lock retries separately: at most one retry for timeouts and two for ref-lock races in one call. A timeout must not use up a ref-lock retry
5. Any other error fails at once with git's own message, as today
6. The retry happens inside the existing per-repo queue, so fetches in one repo still run one at a time

A fetch that hangs twice takes about 2 minutes to fail, and runs queued behind it in the same repo wait that long. They then make their own attempt. This is accepted, to keep the time limit and the queue as they are.

## Acceptance criteria
- [ ] A fetch that times out once and then succeeds starts the agent, with no error toast
- [ ] A fetch that times out twice is tried exactly twice, and the message names the timeout and never contains `Command failed`
- [ ] A timed-out fetch that printed a warning first is still treated as a timeout
- [ ] Errors where git gives a reason (no access, bad remote) still show that reason and are not retried
- [ ] Ref-lock retries from #277 work as before, also after a timeout in the same call
- [ ] Fetches in one repo still run one at a time, and the next one in the queue runs after one that timed out twice
- [ ] The same behavior applies on SSH machines
- [ ] Tests in `electron/ticketWorktree.fetch.test.ts` (its `fakeRunner` already scripts fetch failures) cover: timeout then success, timeout twice, timeout with text in stderr, timeout then ref-lock race, an error with a reason, and the queue moving on after two timeouts
- [ ] Typecheck and tests pass

## Out of scope
- Starting from an old copy of `origin/main` when the fetch fails (#277 decided to keep failing)
- Retrying other network errors
- Changing the 60-second limit, or adding a setting for it
- Time limits on other git and SSH commands
- The `Error invoking remote method 'lane:auto-run': Error:` text in front of the message. `src/shared/ipcError.ts` already strips it elsewhere, if Design wants it gone
- Stopping an ssh process left over from a killed fetch
- Finding out why the connection hung

## Open questions
None.

---

# Design — #383 Auto Run fetch timeout toast

Screenshot: `Design 1.png` (attached). Stitch project `11619235795664756494`, screen `5b4e909cb06c41f3a0937478413e9a25` (`3.0-board-error-toast`).

## Final wording
`Could not fetch origin — git got no answer within 60 seconds. Check your connection and try again.`

- The number of seconds comes from `GIT_TIMEOUT_MS`
- Shown only after the second timeout. Nothing is shown during the retry

## Toast
- Use the existing error toast as it is: no change to markup, CSS, colors, position or close button
- Only the toast's text and position in the screenshot are the design. Stitch made up the sidebar and board around it, and the toast's red text, border and small close button. Don't build any of these

## Drop the technical prefix
- The toast must start with "Could not fetch origin", so `Error invoking remote method 'lane:auto-run': Error:` has to go. This replaces the PRD's out-of-scope line about it
- Use the existing `ipcErrorMessage` (`src/shared/ipcError.ts`) where the Auto Run failure is put in the toast (Auto Run code is in `src/stores/agentRuns.ts`). Design did not trace the exact line
- Other Auto Run errors shown there lose the prefix too, and keep the rest of their text

## Added acceptance criteria
- [ ] The toast shows exactly the final wording, with nothing in front of it
- [ ] Other Auto Run errors show their own message without the `Error invoking remote method` prefix
