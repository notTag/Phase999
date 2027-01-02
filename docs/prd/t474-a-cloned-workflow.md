# PRD: A cloned workflow keeps no links to published swimlanes (#474)

Required: yes. It changes saved data (lane links, and which published entry a publish overwrites).

This PRD is the spec. Where it differs from the ticket, the PRD wins.

Branch `t474-a-cloned-workflow`, worktree `.worktrees/t474`. Code references were read on `c11dc661`, which includes #472. Nothing was run.

Words: an **entry** is a swimlane in Published Swimlanes. A lane is **linked** when it has a `store_entry_id`. The **source** is the workflow that was cloned.

## What we're building
1. A new clone's lanes have no link to an entry.
2. Publishing an unlinked lane no longer overwrites an entry that another lane on that board is linked to. It creates a separate entry.

## Who it's for
A user who clones a workflow so that changes from other projects don't reach it.

## Problem it solves
- A republished swimlane is pulled into a clone while the clone is active.
- Removing the links alone isn't enough. An unlinked lane publishes into the entry with the same first-publishing board and lane id, and a clone keeps its lane ids. **Publish** on the clone would overwrite the source's entry and change every linked board.

## How it should work
- **Clone**: lanes are copied as today, with `store_entry_id`, `synced_at` and `synced_fingerprint` empty. The source isn't touched.
- **Publish**, target entry, first match wins:
  1. The entry the lane is linked to, if it still exists
  2. The oldest entry with this board and lane id that no lane on this board is linked to
  3. A new entry
- "Lane on this board" means the live lanes, plus the stored lanes of every workflow except the active one. The active workflow's stored copy can be out of date, so its live lanes count instead.

## Cases

| Case | Result |
|---|---|
| Swimlane republished, clone is active | Clone unchanged. No **Get update** on it |
| Same, source is active | Source gets the update, with today's rules |
| Source is active again after the clone was | Its links are still there, and it gets waiting updates |
| Clone's lane settings | **Publish**, not **Republish** |
| Lane with unpublished edits or a waiting update is cloned | The clone gets the lane as it is now, unlinked |
| Lane with no prompt files is cloned | Unlinked too. The API returns such lanes unchanged today |
| Clone of a clone | Unlinked, also lanes the first clone has published since |
| Clone's lane published, source linked to the entry | New entry, history starts at version one. Original entry, its history and its links unchanged |
| Same lane published again from the clone | Updates the clone's own entry |
| Source republished after that | Updates the original entry, not the clone's |
| Two clones each publish the same lane | One entry each |
| Lane published before links existed, no lane on the board linked to its entry | Republishes into that entry, as today |
| Several unlinked entries match | The oldest (`created_at`, then `id`) |
| Only lanes on other boards are linked to the entry | Still used as the fallback, by the ticket's decision. So after the source workflow or lane is deleted, a clone's **Publish** overwrites the original entry |
| Source lane published before links existed, then cloned | Whichever lane publishes first takes the old entry. The other gets a new one |
| Clone is active, user opens Published Swimlanes | The original entry says "Already in this workflow", because the lane id is taken |
| Entry deleted | As today. Clones have no link to remove |
| Workflow with unreadable stored lanes | Counts as having no links, as elsewhere |
| Clones made before this ships | Keep their links |

## Decisions
- **Oldest entry wins** when several match: a lane saved before links existed can only belong to the first one
- **The active workflow's stored copy is skipped**, for the reason above
- **Only this board's links are checked**, not `linkedBoardCountsByEntry`, which covers all boards. Using it would change the ticket's rule
- **No schema change, no API change, no renderer change.** The label already follows the link
- **No notice when cloning**, as the ticket says

## Design
Not needed. No control, text, layout or style is added or changed. The existing **Publish** / **Republish** label shows the lane's real state.

## Execution plan
1. **SQLite**, `electron/storage/stateRepository.ts`
   - `cloneWorkflow`: set the `LANE_STORE_LINK_COLUMNS` to null in every copied row
   - Add a private method that returns the entry ids linked on one board: `liveLaneRows`, plus `parseLaneRows` of the workflows whose id isn't `activeWorkflowId(projectPath)`
   - `publishTargetEntryId`: select the matches `ORDER BY created_at, id` and take the first that isn't linked
2. **API**, `server/internal/adapter/`
   - `clonedLanes` (`workflows.go`): apply `storeLink(nil, nil, nil)` to every lane, before the early return for lanes without copied prompts
   - Add the same lookup on `boardReader`, from `lanes`, `workflows`, `activeWorkflowID` and `readableStoredLanes`
   - `saveLaneStoreEntry` (`lanestore.go`): replace `onlyRow` with all matches, `OrderBy` `created_at`, `id`, and take the first unlinked one
3. **Tests**, below
4. **`feature-map.md`**
   - **Clone** bullet: lanes lose their swimlane links, so a republished swimlane doesn't change the clone
   - "Clones have no link": covers workflow links only today. Add swimlane links
   - Lane **Publish** bullet: publishing a clone's lane creates a separate entry while another workflow on the board is linked to the original
5. Log every database query in `docs/dbQueryList.md`

## Tests
`electron/storage/storage.test.ts`, on both stores:
- Clone a board with a published lane, switch to the clone: no `laneStoreLinks`. Republish from the other board: the clone has no outdated lanes, and its lane is unchanged after a pull. Switch back: the source is linked and gets the update
- Publish the clone's lane: two entries, the original's payload, history and links unchanged, other board has no update waiting. Publish it again: still two entries. Republish the source: the original entry changes
- "republishes a lane saved before linking" passes unchanged
- New, SQLite only like that one: two unlinked matches → the oldest is used

`server/internal/api/`:
- `board_test.go`, `TestWorkflowsAreCreatedEmptyClonedOrByDefault`: link a lane with copied prompts and one without, clone, and expect both unlinked and the live lanes still linked
- `stores_test.go`: an unlinked lane publishes into a new entry while a stored workflow is linked to the old one, and into the old one when none is

To run the API tests, start Postgres (`server/compose.yaml`, port 55432) and set `TEST_DATABASE_URL`; see "API server" in `README.md`. Without it, `bun run test` may cover SQLite only, so check that the `api` project ran. If Postgres can't be started locally, CI runs both stores: say so in the PR and wait for CI. Stop what you started.

## Done when
- The ticket's acceptance criteria and the cases above hold on both stores
- Type check, all tests, `gofmt` and `go vet` pass

## Risks
- Published Swimlanes can show two entries with the same name and project. The tooltip tells them apart by id and created date

## Out of scope
Unlinking clones that already exist, linking a clone's lane to the original again, separate lanes per workflow (#471).

## Open questions
None
