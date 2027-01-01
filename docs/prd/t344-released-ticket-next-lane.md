# PRD — Ticket #344: A released ticket keeps its old next lane

## What we're building
The Release dialog's move clears a ticket's old next lane, the same way every other move in the app does.

## Who it's for
Anyone who ships tickets with the Release dialog on the local SQLite database.

## Problem
`StateRepository.moveReleasedTickets` updates only the version, lane and `updated_at`. A ticket that has shipped can still point at a lane it already went through, such as In Development. Every other move uses `ticketLandedInLane` (`src/shared/moveRules.ts`), which clears it.

## How it should work
When a release moves a ticket from `in-dev` to `in-production`:

| Field | After the move |
|---|---|
| Version, lane, `updated_at` | Set, as today |
| Next lane (`moveToLaneId`) | Cleared |
| Ready lane (`readyLaneId`) | Cleared |
| Next lane rules: a single rule with no condition | Cleared |
| Next lane rules: any other | Kept |
| Everything else | Unchanged |

Each call is still all or nothing, with the same error text.

## Cases

| Case | Result |
|---|---|
| Ticket has a next lane, ready lane or unconditional rule | All cleared |
| Ticket has a conditional rule | Rule kept, next lane and ready lane cleared |
| Ticket has none of these | Moves as today |
| One ticket in the batch left the release lane | "N of M tickets left the lane during the release. None were moved." Nothing changes on any ticket, including next lanes |
| One ticket was deleted (moved to the trash) | Counted in N, same error. Not "Ticket … does not exist." |
| One ticket belongs to another project | Counted in N, same error |
| Same id twice in the batch | The second one counts in N, as today |
| Release with more than one version | One call per version. Each call is all or nothing on its own, as today |
| Another window has the board open | It sees the change and doesn't write the old next lane back |

## Execution plan
1. Merge `origin/main` into the branch first. It was 9 commits behind on 2026-12-31, and none of them touch `electron/storage`, `moveRules.ts` or `server`
2. In `moveReleasedTickets` (`electron/storage/stateRepository.ts`), replace the prepared `UPDATE`. Inside the existing transaction, handle the ids one at a time, in order:
	- Read the row by id. If it is missing, count it as unmoved. `updateTicketIf` shows the pattern: select first, then `readTicketWithProject`, which throws on a missing ticket
	- If its project isn't `projectPath` or its lane isn't `RELEASE_LANE_ID`, count it as unmoved
	- Otherwise apply `ticketLandedInLane({ ...current, version }, RELEASED_LANE_ID, updatedAt)` and save with `updateTicketRow`
3. Keep the error, the re-read of the moved tickets and the `patchBaseline` loop as they are
4. Don't call `moveTicket` per ticket: it opens its own transaction, throws different errors and updates the baseline before the batch is known to succeed
5. Add the tests below
6. In `docs/api/db-query-audit.md`, update row S11 and point 4 of section 5, which describe the bug as current

## Tests
In the `moveReleasedTickets` block of `electron/storage/storage.test.ts`. Put #344 in the test names.

- A ticket with a next lane, a ready lane and an unconditional rule lands with all three cleared
- A ticket with a conditional rule keeps it
- A batch where one ticket left the lane changes nothing, including the other ticket's next lane, ready lane and rules
- A batch with a deleted ticket gives the "1 of 2 tickets left the lane" error and changes nothing
- The existing tests pass unchanged

`placesOf` returns only lane and version, so read the full tickets for the new checks.

Run `bunx vitest run electron/storage/storage.test.ts electron/release.test.ts`. The storage file also runs against the Go backend when `TEST_DATABASE_URL` is set, and always in CI. From reading `releases.go`, the Go move already handles all the tested cases, including a deleted ticket.

## Done when
- The ticket's acceptance criteria are met
- The new tests fail on the old code and pass on the new code

## Decisions (PRD agent)
- **PRD needed.** The change affects saved data
- **Design not needed.** It makes an existing move follow the app's existing rules. No control, text or layout changes
- **A deleted ticket counts as one that left the lane.** That is what SQLite does today and what the Go backend does
- **No new check that the Released lane exists.** The release check already blocks a board without it (`electron/release.ts`)

## Out of scope
- Cleaning up tickets that were already released
- The Go backend
- Moves that agents make with plain SQL
