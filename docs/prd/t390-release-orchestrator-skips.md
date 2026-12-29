# PRD — Ticket #390: release every merged ticket, stamped with the version it shipped in

## What we're building
- The Release orchestrator follows every merged ticket in the Release lane, whether or not a Release run started on it
- Each ticket is stamped with the first **published** version that contains its merge commit, by the orchestrator and by the Release button

## Who it's for
Anyone releasing from a board where tickets can reach Release without an agent: merged by hand, dragged, or moved by another lane's agent.

## Problem
The orchestrator's query needs a Release run, so other merged tickets are skipped until the user is asked. When they are picked up later, they get the newest version, not the one they shipped in.

## Correction to the ticket: v0.17.0 has not shipped
Checked 2026-12-29. The `v0.17.0` tag exists only on this Mac. It is not on origin, has no GitHub release or draft, and `origin/main` is still 0.16.0. It is an unfinished release (#353, case A).

So #354, #363, #364, #365 and #366 are tagged but not shipped, and "first tag that contains it" is the wrong test. A tag counts only once its GitHub release is published.

| Tickets | Expected result now |
|---|---|
| All seven, if v0.17.0 is resumed with the Release button | 0.17.0, moved to Done. The tag moves to `main`, so #338 and #340 ship in it too |
| Any that are left in the lane when their version is published | Stamped with that version later, without a build |

## How it should work
**Shipped version** = the first version tag, in version order, that contains the ticket's merge commit and has a published (non-draft) GitHub release. No such tag means the ticket is unreleased.

| Ticket in the Release lane | Result |
|---|---|
| Merged, no Release run | Followed |
| Release run, PR not merged | Followed, holds the batch, as today |
| No Release run, PR not merged | Not followed, doesn't hold the batch |
| Merged, has a shipped version | Stamped with it and moved to Done. Nothing is built for it |
| Merged, unreleased | Joins the next batch |
| Merged, only in an unpublished tag | Unreleased |
| Only shipped tickets are left | No build |

## Technical direction
### 1. App query (`src/shared/orchestrator.ts`)
In `watchedTicketsWhere`, when `laneId === RELEASE_LANE_ID`, the lane clause becomes:
```sql
(lane_id = 'in-dev' AND (json_extract(agent_run_json, '$.laneId') = 'in-dev' OR pull_request_state = 'merged'))
```
The ticket, Warp and headless queries all use this function, so they stay in step. For any other lane the SQL is unchanged, character for character.

`RELEASE_LANE_ID` is what the Release button already keys on. Boards that call this lane "In Dev" get the wider query too. With the app's default prompt that only adds merged tickets to the report.

### 2. This board's saved Release prompt
Column `swim_lanes.current_agent_orchestrator_prompt`, lane `in-dev`. Changes:
- Replace the pasted "Ticket state" query with `{{ticket_state}}`
- Needs you: a missing tab counts only while the PR is not merged. Skipped tickets never had a tab, so today's wording would flag each one
- Ready: confirm the merge with `gh`, since the saved PR state can be stale. Read the merge commit there too (`--json mergeCommit`)
- Before a release, sort the ready tickets:
  1. `git fetch --tags origin`
  2. `git tag --contains <merge commit> --sort=v:refname`
  3. Take the first tag for which `gh release view <tag> --json isDraft --jq .isDraft` prints `false`
  4. Found: set that version and move to Done, using the existing one-statement update with that ticket's number
  5. Not found: keep it in the batch
- Batch empty: skip the release
- Version on local `main` already tagged but not published: don't run `mise run release:minor`, which would bump past it. Report as needs you: resume it with the Release button
- Allow this extra stamping write next to Release step 5 in the "only database write allowed" line

Apply it from Lane settings, or as one `UPDATE` after a backup, once the code is merged. Record the final text in the PR. A running orchestrator keeps its old prompt until it is relaunched, and the app must include change 1.

### 3. Release button (`electron/release.ts`, `src/shared/release.ts`)
Decision: fixed here, as the ticket suggests.

Today, tickets that are in the latest published tag are stamped with that latest version, even if an older one shipped them. Tickets not in any published tag are already handled correctly.
- Add `shippedVersion?` to `ReleaseTicket`, set in the check from the rule above. `listReleases` already returns which releases are published
- `moveTickets` groups by `shippedVersion ?? run.version` and calls `moveReleasedTickets` once per version. Storage and the Go endpoint need no change
- `confirmResult` compares each ticket with its own version
- `requireFeatureMapEntries` skips tickets that have a shipped version
- Positions stay as they are: shipped tickets are stamped first, and the next check offers the new batch

## Known limits
- A ticket whose saved PR state is not `merged` yet is missed until the app refreshes it. #372 does that every 5 minutes on an open board
- Stamping several versions is one write per version. If a later one fails, a new check picks up the tickets left

## Out of scope
- #372, #345 and #344, as on the ticket
- The `syzr` and `P999-Web` boards have the same saved Release prompt, with this repo's path pasted into its queries and its stamping write. Their Release orchestrators would read and write this board's tickets. The user should replace those prompts; this ticket only changes this board
- Resuming v0.17.0 itself

## Design
Mock: `Design/t390-release-mixed-versions.html` (Design 1). New wording and one more ticket group in the existing list. No new steps, controls or CSS.

**Mixed** = at least one shipping ticket has a `shippedVersion` that differs from the run's version. Everything below applies only then. Otherwise the text stays as it is today.

| Where | Text when mixed |
|---|---|
| Move step's detail | 4 tickets, each stamped with its own version |
| Summary, published (A) | v0.17.0 is published, but 4 shipped tickets have not moved. Continues at step 5. Tickets are stamped with the version they shipped in. |
| Summary, tag moves (B) | …builds from there. 2 of 4 tickets ship. 2 already shipped in earlier versions and only move to Done. |
| Summary, built or tagged | v0.17.0 is built but not published. Continues at step 4 with the 2 tickets already in it. 2 already shipped in earlier versions and only move to Done. Anything merged later waits for the next version. |
| Summary, move step failed (C) | v0.17.0 is published. Some tickets may not have moved. |
| Confirm step's problem | Title: These tickets are not in Done with their own version: Detail: #350 (0.16.0), #338 (0.15.0) |

- **Singular:** "1 shipped ticket has not moved" and "1 already shipped in an earlier version and only moves to Done"
- **Counts:** "N tickets ship" and "the N tickets already in it" leave out tickets with a `shippedVersion`. If none are left, "Continues at step 4." ends there. The open questions note stays where it is
- **Ticket groups:** tickets with a `shippedVersion` go in their own group, "Already shipped", below "Ships", "Shipping" or "Waiting to ship". Once moved, all tickets are in "Moved to Done", as today
- **Ticket row:** a ticket with a `shippedVersion` shows "Shipped in v0.16.0" on the row's existing `.reason` line, in every group. In A that includes the ones from v0.17.0. An open questions warning still shows, on its own line below
- **All from one older version:** still mixed, because it differs from the run's version, but the move step says "2 tickets, stamped 0.16.0"
- **C:** each version is its own write, so "No tickets moved" could be false after a failure. "Run again" checks first and shows the tickets left, as it already does when the batch changed
- **Titles and buttons:** unchanged ("Resume v0.17.0", "v0.17.0 is released")
- **Resume with only shipped tickets:** still allowed. It finishes a release that was already started and never starts a new one

## Acceptance criteria
- [ ] Every row of the behavior table holds
- [ ] A merged ticket with no Release run is released without asking the user
- [ ] A ticket only in an unpublished tag is treated as unreleased
- [ ] The orchestrator never bumps past a tagged, unpublished version
- [ ] The Release button stamps tickets from two published versions with their own versions
- [ ] The ticket, Warp and headless queries agree, and other lanes' queries are unchanged
- [ ] This board's saved prompt uses `{{ticket_state}}` and has no pasted copy of the query

## Testing
- `orchestrator.test.ts`: all three queries for `in-dev` and for one other lane. Run the SQL against a small in-memory table covering run/no run and merged/not merged
- The existing scoped-query test uses the `in-dev` lane, so it needs the new clause
- `release.test.ts`: tickets from two published versions, a ticket only in a draft's tag, and a mixed batch that builds nothing for shipped tickets
- `release.test.ts` and `ReleaseDialog.test.ts`: each text in the Design table, the "Already shipped" group, and unchanged text with one version
- Include #390 in test names and any test window's title, and close the window afterwards

## Branch
`t390-release-orchestrator-skips`, worktree `.worktrees/t390`
