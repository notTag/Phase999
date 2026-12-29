# PRD: Ticket #392: a waiting ticket starts when the one before it merges

## What we're building
A ticket can say which tickets it waits for, and the lane where the wait starts to count (the **hold lane**). The app doesn't start an agent on it there until the last awaited ticket is finished, then starts it by itself.

## Who it's for
- Anyone who splits work into a chain of tickets and runs them with Full auto
- Agents that create those tickets, and orchestrators that watch them

## Problem
The rule lives in description text the app can't read. Agents wait in open tabs, and when the awaited PR merges the user has to drag the next ticket. In #338 → #342 this happened at every step.

## How it should work

### Setting a wait
- **Waits for:** one or more ticket numbers from the same project
- **Hold lane:** optional. Without one, the board's `in-development` lane is used (lane ids survive renames; 11 of the 13 boards on this machine have it). A board without that lane needs a pick
- The user sets, changes and clears both on the ticket. Agents use `pt`:
  - `pt ticket create ... --waits-for 338,339 [--hold-lane <lane>]`
  - `pt ticket update <n> --waits-for 338 [--hold-lane <lane>]`; an empty string clears either one
- Refused with a clear message: a number not on the board, the ticket itself, a loop of any length, a lane not on the board
- An awaited ticket that is already finished is dropped at the next check

### When a ticket is held
A ticket is held while it still waits for something and is in the hold lane **or any lane after it** in board order, so skipping a lane doesn't skip the wait. If the hold lane is gone and the board has no `in-development`, it is held in every lane: a late start is safer than an early one.

The move is never blocked, only the agent's start. Lanes before the hold lane run as usual.

### When an awaited ticket is finished
Either one is enough:
1. It is in a lane that counts as closed
2. Its PR is merged, and the merge is later than the awaited ticket's first entry into the waiting ticket's hold lane or a later lane

The second part of rule 2 keeps an early docs PR from ending the wait. Comparing with the *current* lane, as #372 does, would fail here: the awaited ticket moves on right after its merge.

A deleted awaited ticket also ends its part of the wait. A PR closed without merging doesn't.

### What happens then

| Situation | Result |
|---|---|
| One of several awaited tickets finishes | It is removed from the list; still held |
| Last one finishes, Full auto, ticket is held | Wait is cleared, agent starts once through the normal hand-off |
| Last one finishes, ticket still in an earlier lane | Wait is cleared, nothing starts |
| Last one finishes, no Full auto | Wait is cleared, nothing starts |
| Held Full auto ticket enters the lane | No agent, no error. Notice: `Full auto held #342: waits for #341` |
| Lane Auto Run | Held tickets are skipped and named in the notice, even when checked. They don't count in the button's number |
| Run on one held ticket | Asks first, naming the awaited tickets. Going ahead clears the wait, so nothing starts twice |
| User or agent clears the wait by hand | Label goes, nothing starts by itself. Run starts it |
| Waiting ticket reaches a closed lane | Wait is cleared |
| Ticket is cloned | The clone waits for nothing |

In a chain, finishing #338 starts #339 only: #340 waits for #339, which isn't finished.

### What people and agents see
- Card: `waits for #N` in every lane until the wait ends
- The ticket's agent prompt gets a `Waits for:` line with the numbers and hold lane, so an agent in an earlier lane finishes its work instead of waiting in its tab
- The orchestrator's ticket query shows the wait, with one rule: a held ticket has no agent on purpose, the app starts it, so don't report it missing or ask the user to move it

## Technical direction
1. **Two ticket columns:** `waits_for_json` (list of ticket numbers) and `hold_lane_id`. Null means no wait. The list holds only what is *still* awaited, so it is the saved state and no separate queue is needed. Add to `electron/storage/schema.ts`, `rowMappers.ts`, `stateRepository.ts`, `electron/ipcValidators.ts`, `server/internal/postgres/schema.sql` and `tickets.go`, plus the schema and state fixtures in `server/testdata`.
2. **Rules in `src/shared/moveRules.ts`**, as pure functions next to `completionMoves`: which awaited tickets are finished, whether a ticket is held, whether a wait makes a loop. Lane entry times come from `ticket.laneVisits`.
3. **Check state, not change.** Run the check on every board write and outside refresh, and **once after `load()`**, which today compares nothing. That covers a restart and merges or moves made while the app was closed.
4. **Clearing the last wait is a claim.** Several windows can have the same board open, each with its own connection. Add one conditional write to both backends: clear the wait only if it still has the value this window read, and return whether it did. Only the window that gets "yes" starts the agent. The API already has this shape in the `from` check on ticket moves (409 when it no longer matches).
5. **Gate every start path** with the same held check: `startFullAutoHandoffs` (also covers parked and deferred hand-offs) and `autoRunSplit` / `splitRunnable`. `splitRunnable` lets checked tickets through on purpose, so the held check must be separate from its `running` check.
6. **Release through `startFullAutoHandoffs`**, so machine, model, worktree and orchestrator choices stay the same. If one refresh holds both the lane move and the finish, the ticket is in both lists: keep one hand-off per ticket id.
7. **Orchestrator text goes in `ticketStateSection`** (`src/shared/orchestrator.ts`), not the default prompt, so boards with a saved prompt get it too.
8. **`pt` exists twice:** `scripts/lib/ticket-cli.mjs` and `server/internal/cli`. Both need the options and the same refusals; the shared suite is `scripts/ticket-cli-suite.mjs`.
9. Clean up references: deleting a lane clears it as hold lane (`withoutLane`), deleting a ticket removes its number from every wait in the same write (numbers can be reused), cloning drops both fields.
10. Update `feature-map.md`.

## Known limits
- Merges are only looked up for the board on screen (#372), so a wait on another board ends when that board is opened, or when an agent saves the merge
- If the app dies between clearing the wait and starting the agent, the start is lost, as with any hand-off today (#389)
- A raw SQL write can create a loop. Both tickets then stay held, with their labels showing, until someone clears one

## Out of scope
- Waiting for a ticket in another project, or for a lane other than a finished one
- Reading waits out of description text
- Drawing waits in the graph view
- Retrying failed or missed launches (#389). That ticket must skip held tickets

## Acceptance criteria
- [ ] Every row of the behavior table holds
- [ ] The user can set, change and clear the wait and the hold lane; so can `pt` on create and update
- [ ] Self-waits, loops, unknown numbers and unknown lanes are refused in the app and in both `pt` versions
- [ ] An awaited ticket's docs PR, merged before it reached the hold lane, doesn't end the wait
- [ ] The held agent starts exactly once, also with two windows open on the board
- [ ] It starts after a restart, and when the finish happened while the app was closed
- [ ] Finishing #338 starts #339 only
- [ ] Deleting an awaited ticket ends its part of the wait; a PR closed without merging doesn't
- [ ] The orchestrator query and rule show a held ticket, with default and saved prompts
- [ ] Tickets with no wait behave exactly as today
- [ ] Works on SQLite and the Go API

## Testing
- `moveRules.test.ts`: finished, held and loop rules, one test per table row
- Store tests: load with a finish already saved; move and finish in one refresh; two windows claiming the same wait
- Repository and Go API tests: round trip, conditional clear, ticket and lane delete
- `ticket-cli-suite.mjs`: options and refusals
- Put #392 in test names and any test window's title, and close the window afterwards

## Design
**Needed.** It adds a card label, fields on the ticket, a Run warning and notices.

Design decides: where the label sits on the card and how held looks different from waiting in an earlier lane; how tickets and the hold lane are picked, including on a board with no default; the refusal messages; the Run warning; final wording of the notices.

## Branch
`t392-ticket-dependencies-a`, worktree `.worktrees/t392`
