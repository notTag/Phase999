# PRD: Ticket #438, story points field in the ticket modal

## What
An optional **Story points** select in the ticket modal's Details section: Not set, 1, 2, 3, 5, 8, 13. The value is stored on the ticket and sent to agents when set.

## Who it's for
- The person running the board, who sizes tickets and wants to see the size without reading the description
- Lane agents, which get the points in their prompt

## Problem
The Ticket Points lane writes "Points: 2" as text in the description. It is hard to spot, and the app can't use it.

## How it works
- The select sits in Details, right after Assignee, and saves on change like Assignee
- "Not set" clears the value
- The Ticket fields menu can hide it. Hiding is display only: the value stays and the agent still gets it
- The field starts visible for everyone, including people with saved preferences (`hideNewDefaultHidden` only hides fields listed in `MODAL_FIELDS_HIDDEN_BY_DEFAULT`)
- A value written to the database from outside shows in an open modal, through the existing outside-write refresh
- A clone keeps the points (`cloneTicketOnBoard` copies every field it doesn't exclude)

## Code today (read on `f543395e`)
- Modal: `src/components/board/TicketModal.vue:711`, the Assignee select to copy
- Fields menu: `TICKET_MODAL_FIELDS`, `src/shared/preferences.ts:33`
- Type: `Ticket`, `src/shared/tickets.ts`
- Write check: `TICKET_PATCH_FIELDS` and `isPatchFieldValid`, `electron/ipcValidators.ts`. `version` has no value check here, so copying `version` alone would accept any points value
- SQLite: `tickets` and `ADDED_COLUMNS` in `electron/storage/schema.ts`; `ticketFromRow` and `ticketValues` in `rowMappers.ts`; the INSERT and UPDATE in `stateRepository.ts`. `ticketValues` is positional, so its order must match both statements
- Agent prompt: `ticketMetadataLines`, `src/shared/agents.ts:260`
- Go server: `ticketFields` in `server/internal/adapter/fields.go`, codecs in `codecs.go`, `server/internal/postgres/schema.sql`, and `columnAdditions` in `schema.go`

## Requirements
- R1. One TypeScript definition of the scale (1, 2, 3, 5, 8, 13) with a type and a guard, used by the select, the write check and the row mapper. The Go server keeps its own list
- R2. `storyPoints` is optional on `Ticket`. Column: `tickets.story_points`, a nullable integer with no default
- R3. SQLite: add the column to the table and to `ADDED_COLUMNS`. No backfill
- R4. Postgres: add the column to `schema.sql` and a `columnAdditions` entry, so an existing server database gets it at start
- R5. Keep the schema version at 13 in both places. The column is optional and older builds ignore it. Raising the version would make older checkouts refuse to write
- R6. Main process: a patch with a number outside the scale, a fraction or text is refused. `null` clears
- R7. Go server: a codec that stores only scale values, with an error that lists them. `null` clears
- R8. Both stores read a value outside the scale as not set. The app's next save of that ticket may then clear the stored value, which is accepted
- R9. Agent prompt: `Story points: 3`, next to the Version line, only when set
- R10. Ticket fields menu: `Story points`, section `details`, listed after Assignee
- R11. `feature-map.md`: the ticket field table, the Ticket fields list, the Details section list and the agent prompt line. Update the README if it lists ticket fields

## Acceptance criteria
- [ ] Details shows Story points with Not set, 1, 2, 3, 5, 8, 13
- [ ] A picked value is still there after a restart
- [ ] Not set clears the value
- [ ] An older SQLite file opens with every ticket not set and nothing else changed
- [ ] An existing Postgres database gets the column when the server starts, with its tickets unchanged
- [ ] The main process and the Go server refuse 4, 2.5 and "3" (text), and accept `null`
- [ ] A 4 written straight to the database shows as Not set, and the modal still works
- [ ] A valid value written straight to the database shows in an open modal
- [ ] The Ticket fields menu hides and shows the field, and it starts visible with saved preferences
- [ ] The agent prompt has the line only when points are set
- [ ] A cloned ticket keeps its points
- [ ] `feature-map.md` lists the field

## Tests
- `ipcValidators`: each scale value, `null`, and the refused values above
- Storage: save, reopen, clear, value outside the scale, older database without the column
- `schemaFixture.test.ts`: refresh `server/testdata/sqlite-schema.sql` with `bun run test -u`, and check that the diff holds only the new column
- `agents.test.ts`: line present and absent
- `TicketModal`: options, save, clear, hidden
- Clone keeps the points
- Go: PATCH accepts, refuses and clears; `EnsureSchema` adds the column; the SQLite to Postgres import carries the value (`state-seed.sql`, `state.json`)
- Check in the running app with an isolated database, not the live one. Name tests and windows with #438, and close them after

## Out of scope
- Points on the card, in the New Ticket modal, in filters or as lane totals
- Copying "Points:" text from descriptions into the field
- A scale per board

## Risks
- Positional column lists: a value in the wrong place would save into another field. The save and reopen test covers it
- The scale exists in TypeScript and in Go. Tests on both sides use the same values
- The server's SQLite import refuses a file without the column until the updated app has opened it once. That is the existing behavior for added columns

## Design
Needed: it adds a control to the ticket modal. Small, it follows the Assignee select.

## Open questions
None.

## Branch / worktree
- Branch: `t438-add-a-story`
- Worktree: `/Users/nicktag/Code/Projects/Phase999/electron-app/.worktrees/t438`

## Design spec
Mock: `Design/t438-story-points-field.html` on branch `t438-add-a-story`, attached as Design 1. It uses the app's real CSS and shows not set, set, dark, the Ticket fields menu, the choices and the narrowest graph panel (280px).

### Layout
- A full-width select in Details, right after Assignee and before Description, with the same look as Assignee
- No hint under it, no icon and no color per value

### Text
- Label: Story points
- Choices, in this order: Not set, 1, 2, 3, 5, 8, 13. Numbers only, no "points" after them
- Ticket fields menu: Story points, between Assignee and Description

### Behavior
- Saves on change. Not set clears the value. No "Saved" message, like Assignee
- A stored value outside the scale shows as Not set, with no error
- Unticking it in the Ticket fields menu removes the field, and Description moves up. The value stays

### Accessibility
- The label wraps the select, so its name is "Story points". Keyboard use is the native select's

### CSS
- None. The existing label and select styles cover it, down to 280px

## Scope change, 2026-12-30
Ticket Points agents fill in the field themselves (user decision, relayed by the Lead Orchestrator).
- Both ticket CLIs take `ticket update <n> --story-points <points>`. An empty string clears it, and values outside the scale are refused
- With `sqlite3`, agents write `tickets.story_points`
- The new lane prompt line is in the PR. The saved prompt changes only after the user has seen the wording and their app has the column

## Decisions
- PRD agent: a stored value outside the scale reads as not set, and the app's next save of that ticket may clear it
- In Development agent: a value written from outside shows after about 10 seconds, like every other field
- Review agent: main moved to schema version 14 with #441. Version 14 stays, with both tickets' columns
- Review agent: `pt` refuses a database that lacks a needed column as an older schema and names the column. Before, every write failed with a raw SQLite error
- Review agent: the review showed no new pattern for `docs/bugs.md`
