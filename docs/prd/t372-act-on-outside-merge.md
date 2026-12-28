# PRD — Ticket #372: act on a PR merged outside its agent

## What we're building
When a ticket's PR merges and no agent is running on the ticket, the app treats the ticket as finished in its lane, as a completed agent run does today:
- **Full auto ticket:** moves to its Next Lane, and that lane's normal hand-off runs
- **Any other ticket:** the card shows the existing `ready → <Next Lane>` label. The ticket stays where it is

The app also re-checks open PRs while a board stays open, so the merge is noticed without a reload.

## Who it's for
Anyone who merges PRs themselves on GitHub, or whose agent stops before the merge.

## Problem
The app saves that a PR merged and does nothing with it. The ticket sits in its lane until someone asks. #364 missed v0.16.0 this way, and #327 needed a question to get moving.

## How it should work
**The merge rule.** A ticket is finished by its merge when all of these hold:
1. Its PR state is `merged` and the merge time is known
2. The merge time is later than the time the ticket entered its current lane
3. No agent run on the ticket is marked `running`
4. Its lane is shown in the active workflow and doesn't count as closed
5. Its Next Lane resolves to another lane on the board (the ticket's own Next Lane wins over the lane's)
6. It isn't already marked ready in this lane

| Situation | Result |
|---|---|
| Merged, no agent, not full auto | `ready → <Next Lane>` shows, ticket stays |
| Merged, no agent, full auto | Moves once, next lane's agent starts as usual |
| Merged while an agent runs | Nothing. When the run ends in any way (succeeded, failed, blocked, interrupted, killed), the rule is checked again |
| Merged ticket dragged back to an earlier lane | Nothing: it entered that lane after the merge |
| PR merged in an earlier lane (a docs PR) | Nothing |
| Lane counts as closed, or has no Next Lane | Nothing |
| PR closed without merging | Nothing |
| Checklist has unticked items | The merge still counts, as a completed run does |
| Full auto switched on after the label is showing | Nothing by itself, as today |

**Re-checking.** While a board is open, check its unmerged PRs every 5 minutes, on top of the check when the board opens.

## Technical direction
1. **Put the rule in `completionMoves`** (`src/shared/moveRules.ts`) as a third reason next to `gateJustPassed` and `runCompleted`. Every write and outside refresh already passes through it, and moves, labels, notices and hand-offs follow from it. `refreshPullRequest` needs no change.
2. **Check the current state, not the change.** The other two reasons compare before and after. This one must not, so that a merge seen during a run fires when the run ends. It still moves only once: after a move, the new lane's entry time is later than the merge.
3. **Lane entry time** comes from the open entry in `ticket.laneVisits` whose `laneId` is the current lane. No such entry means the rule doesn't apply. This also covers the moment after a move, before the new visit is loaded. No schema change.
4. **Timer in `BoardView.vue`** calls `refreshBoardPullRequests` for the board on screen. Wait 5 minutes after one pass finishes before starting the next, so slow passes never overlap. Stop on unmount and on project switch.
5. **Correct the label tooltip.** It says "Move rules and checklist pass", which is false after a merge. Design picks the words.
6. Update the ready badge and PR refresh entries in `feature-map.md`.

### Watch out for
- **False "Full auto paused" notice.** `reconcileAgentRuns` posts it for every interrupted full auto ticket after its write. If that write moved the ticket because of a merge, leave the ticket out of the notice.
- **Compare times as numbers** (`Date.parse`). GitHub's have no milliseconds, the app's do.
- **All boards are evaluated on every write**, not only the open one. Any merged ticket that already meets the rule is acted on at the first write after upgrading. On this machine no ticket does (checked 2026-12-28).

## Decisions (PRD agent)
- **5 minutes.** The busiest board on this machine has 17 tickets the app would check: about 204 lookups an hour against 5000 (a PR closed without merging can take two requests). Shorter saves little, since the wait being fixed is hours.
- **No pause when the window is in the background.** Full auto is often left running there.
- **A failed, blocked or interrupted run doesn't stop the rule.** The merge is the evidence that the lane's work landed.
- **Any run marked running holds the rule**, including one started in an earlier lane.

## Known limits
- **An agent tab left open and idle still counts as running.** The rule then waits until the run is marked ended. #364 is in this state today: its Merge Request Review run is still `running`. The ticket puts stale running status out of scope (#378), so this feature alone would not have moved #364 while that tab was open.
- **A second PR on the same ticket isn't picked up by itself.** Once a ticket's saved PR is merged, the app stops checking it. A later PR counts only after its URL is saved on the ticket.
- Without a GitHub token the limit is 60 requests an hour, so a large board can hit it. The pass stops quietly on a rate limit, as today.

## Out of scope
- Asking an agent to judge conditional Next Lane rules after a merge: the default Next Lane is used
- Noticing merges while the app is closed or no board is open; the next board open catches them
- Stale running status (#378)
- A lane setting to turn this on or off, or to hold tickets until merge (removed in #127)

## Design
Mock: `Design/t372-merged-outside-agent.html`, 8 frames on the app's real CSS. Attached to the ticket as "Design 1". First pass: Stitch project `11619235795664756494`, screen `eeb2dc8617074dc997bf1faf0dc51c9b`; the mock is the reference.

**One sentence covers every cause.** The label only stores that the ticket is ready, not why, so a sentence per cause would need new data. The purple dot on the card's PR link already shows the merge.

| Where | Today | New |
|---|---|---|
| Ready label tooltip (`TicketCard.vue`) | Move rules and checklist pass; ready to move to `<lane>` | Finished in this lane. Ready to move to `<lane>` |
| Full auto hint under "When it's done" (`TicketModal.vue`) | Full auto is on: moves to `<lane>` when the checklist completes. | Full auto is on: moves to `<lane>` when the work in this lane is finished. |
| Full auto tooltip, last sentence (`LaneSettingsModal.vue`) | … set where a ticket moves when its checklist is done. | … set where a ticket moves when its work in the lane is finished. |
| Notice after a full auto move | Moved #364 to Release. | No change |

- **Look:** no new CSS, colors, icons or motion. The label keeps its place after the title and wraps with long lane names as today
- **While an agent runs:** only the running dot shows, with nothing to say a merge is waiting
- **Re-check every 5 minutes:** no spinner, message or "last checked" text
- **Not part of this ticket:** the label's fixed green has 2.1:1 contrast on Solarized Light cards (6.6:1 on Solarized Dark, 9.2:1 on Dark High Contrast). It already looks this way today

## Acceptance criteria
- [ ] Every row of the behaviour table holds
- [ ] A full auto ticket moves exactly once per merge, and the next lane's agent starts once
- [ ] A merge is noticed within about 5 minutes with the board left open
- [ ] Leaving or switching the board stops its timer, and passes never overlap
- [ ] The ticket's own Next Lane wins over the lane's
- [ ] No "Full auto paused" notice for a ticket the merge moved
- [ ] The label's tooltip is true after a merge, and the three texts in the Design table match it word for word

## Testing
- `moveRules.test.ts`: one test per table row, plus own Next Lane, missing lane visit, and a second pass after the move doing nothing
- `githubSync.test.ts`: a refresh that learns of a merge marks one ticket ready and moves a full auto one
- Reconcile: a run interrupted after its PR merged moves the ticket and posts no paused notice
- Timer with fake timers: repeats, doesn't overlap, stops on unmount and project switch
- Include #372 in test names and any test window's title, and close the window afterwards

## Branch
`t372-a-ticket-whose`, worktree `.worktrees/t372`
