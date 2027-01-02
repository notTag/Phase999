# PRD — Ticket #471: Tickets should not be shared across workflows

Branch `t471-tickets-should-not`, worktree `.worktrees/t471`. `main` was merged in on 2027-01-01, #472 included.

Waits for #474 (same clone code). Criterion numbers are the ticket's.

## What we're building
When the user clones a workflow, every lane in the clone gets an id of its own. Everything in the clone that pointed at a source lane points at the clone's lane instead: Next Lane, next lane rules, and lane ids written in the prompts.

## Who it's for
Anyone with two or more workflows on one board, above all when agents move the tickets.

## Problem
A ticket stores only a lane id. A clone keeps the source's lane ids, so both workflows show the same tickets, and a move in one is a move in the other.

## How it should work

### New lane ids
- A clone's lane id is the source id plus a suffix that all lanes of that clone share: `in-dev` becomes `in-dev--3f9a1c2e` (two hyphens, 8 random hex digits)
- Cloning a clone replaces the suffix: `in-dev--3f9a1c2e` becomes `in-dev--b07d44e1`
- The **base id** is the id without its suffix. It is how the app still recognizes the lanes it treats specially (next section)
- If two lanes of the source have the same base id, the first in board order keeps the base. Each other one gets a plain random UUID
- No status (`unassigned`) keeps its id. #480 handles it

### Lanes the app knows by a fixed id
The ticket names only GitHub Issues. The code has three more, and all would break in a clone:

| Base id | Used for | Without this work, in a clone |
|---|---|---|
| `github-issues` | import target, its filter toggle | import adds a second lane |
| `in-dev` | Release button, release tickets, orchestrator prompt rules | no Release button, and the orchestrator may start releases |
| `in-production` | where a release moves its tickets | release is refused |
| `in-development` | default hold lane for "Waits for" | waiting tickets are held in every lane, or their wait never ends |

Each lookup compares the base id, and looks only at the active workflow's lanes.

### Lane ids written in prompts
Applies to the copied agent and orchestrator prompt files, every prompt column of the lane row, and the text of next lane rules. Only ids of lanes in the source workflow count, and matching is case-sensitive.

1. **Whole ids only.** No letter, digit, `_`, `-`, `/` or `.` right before it, and no letter, digit, `_`, `-` or `/` right after it. A `.` after it is fine unless a letter or digit follows. So `in-dev` never matches inside `in-development`, `docs/in-dev.md` or `feature/in-dev`
2. **Ids with a hyphen or digit** (`in-pr`, `hero-deploy`, UUIDs): every whole mention is replaced
3. **Ids that are one plain word** (`idea`, `prd`): replaced only where the text means a lane:
	- alone in quotes, backticks or parentheses: `'prd'`, `` `prd` ``, `(prd)`
	- before "lane", "swimlane" or "swim lane": "the prd lane"
	- after "lane id", `lane_id =`, `laneId:` or `lane =`, and after "to", "in", "into" or "from lane"
	- after any other "lane" only when punctuation or the end of the line follows, so "in this lane review the diff" stays as it is
	- after a CLI flag that takes a lane: `--to`, `--from`, `--lane`, `--watch-lane`, `--next-lane`, `--hold-lane`
	- after "to", on a line that also says "move", when punctuation or the end of the line follows: "move the ticket to prd."
4. Replace in one pass over the original text, so a new id is never matched again

Checked against every prompt on this Mac: these rules cover all real lane mentions, and leave "didn't capture the idea clearly" alone.

### What a clone does not change
The source workflow, its tickets, its prompt files and its lane ids. The clone starts with no tickets in its lanes, and the board stays on the source workflow, as today.

## Cases

| Case | Result |
|---|---|
| Clone, then switch to the clone | All lanes, no tickets in them. No status still shows its tickets (#480) |
| Ticket moved in the source | Never shows in the clone, and the reverse |
| "Move to workflow" from source to clone, and back | Works as today. The ticket lands in the picked lane and leaves the other workflow |
| Cloned twice, or a clone is cloned | Every workflow has different lane ids |
| Next Lane or a rule points at a lane of the source | Points at the clone's matching lane |
| Next Lane or a rule points at No status | Unchanged |
| Next Lane or a rule points at a lane that is no longer in the source | Left out of the clone. It did nothing in the source |
| Prompt uses `{{lane_id}}` or `{{next_lane_id}}` | Text unchanged; it already fills in the clone's id |
| Prompt names a lane only by its name | Unchanged; names are the same in the clone |
| Lane with no prompt files | No folder is made, as today |
| Lane that runs a script | Same script file as the source, unchanged. The script gets the clone's ids in `PHASE999_LANE_ID` and `PHASE999_NEXT_LANE_ID`. Ids hard-coded in a script are not replaced |
| Global rules, standing answers, variables, Lead Orchestrator prompt | Shared by the whole board, unchanged. None on this Mac names a lane id |
| Clone fails (name taken, disk full, lanes changed meanwhile, server error) | No workflow and no folders left behind, as today |
| API answer lost after the clone was saved | Copied prompt files are kept, as today |
| Locked source | Can be cloned, as today |
| GitHub import, clone active | New issues go to the clone's GitHub Issues lane. Issues already on the board, in any workflow, are not imported again |
| GitHub import, active workflow has no such lane, another workflow has `github-issues` | The new lane gets `github-issues--<suffix>`, so the two don't share it. If the id is free on the board, it is `github-issues` as today |
| GitHub issue closed as completed | Its ticket moves as today. One in a workflow that isn't active stays there until a pull with that workflow active |
| Ticket waits for one in another workflow | That one counts as finished when its lane's match in the active workflow, by base id, closes tickets, or when its PR merged after it entered such a lane from the hold lane on |
| Release, clone active | Lists and moves only tickets of the clone's `in-dev` lane, to the clone's `in-production` lane |
| Workflow switched during a release | Tickets still go to the `in-production` lane of their own workflow: the target takes its suffix from the ticket's lane |
| "Waits for" in the clone, no hold lane picked | Held from the clone's `in-development` lane on |
| Ticket with a picked hold lane is moved to another workflow | As today between workflows with different lanes. Not changed here |
| Column widths, hidden lanes, filter chips, hidden lane fields | The clone starts with the source's. Changing one later changes only that workflow |
| Headless orchestrator running in the source | Not copied to the clone |
| Clones made before this ticket | Keep sharing until #479 |
| Automatic clone from #475, if merged first | Keeps its lane ids until #481. This code must not give it new ones |
| Older app with a newer server | Clone is refused with "Update the app to clone workflows.", and nothing is saved |

## Execution plan

1. **Shared helpers**, new `src/shared/laneIds.ts`
	- `baseLaneId(id)`, `laneWithBaseId(lanes, baseId)`, `siblingLaneId(laneId, baseId)` (same suffix, other base)
	- `clonedLaneIds(lanes)`: map of source id to new id. One named check decides which lanes keep their id: only `unassigned`
	- `withLaneIdsReplaced(text, laneIds)`: the prompt rules above
2. **SQLite clone**, `cloneWorkflow` in `electron/storage/stateRepository.ts`
	- Make the id map first, pass it to `copyPrompts`, then write the new ids, prompt columns, `next_lane_id` and `next_lane_rules_json`
	- Drop targets that are not on the board with the existing `nextLaneOnBoard` and `nextLaneRulesOnBoard`, before mapping
	- Refuse if a new id is already used by any workflow on the board
	- Keep #474's clearing of the swimlane links
3. **Prompt files**, `lanePromptCopier` in `electron/ipcHandlers.ts`: `CopyLanePrompts` gets the id map; replace ids in the text before it is written. Still keyed by source lane id
4. **API clone**
	- `cloneWorkflow` in `electron/storage/apiStorage.ts` makes the map and sends it as `laneIds` next to `promptPaths`
	- `clonedLanes` in `server/internal/adapter/workflows.go` checks it: exactly the board's lanes without `unassigned`, values not blank, all different, none in use on the board. Then it applies the same changes as step 2
	- New `server/internal/adapter/laneids.go` with the base id, sibling and replace functions
	- No database change, so `SCHEMA_VERSION` stays
5. **Fixed lane ids**: find them by base id
	- GitHub: `src/shared/github.ts`, `BoardFilters.vue`, `boardContext.ts`. `lanesOnlyInInactiveWorkflows` tells whether `github-issues` is taken
	- Release: `BoardLanes.vue`, `BoardView.vue`, `src/shared/orchestrator.ts`, `electron/release.ts`, `moveReleasedTicketRow` in `stateRepository.ts`, `server/internal/adapter/releases.go`. The target is `siblingLaneId` of the ticket's lane. Check before the release that this lane exists
	- Hold lane: `src/shared/ticketWaits.ts`, `TicketWaitFields.vue`, `requireHoldLane` in `server/internal/adapter/waits.go`. In `waitingTicketsOnView`, a wait with no picked lane uses the active workflow's default hold lane. `heldTicketsRule` in `orchestrator.ts` must print that lane's real id
	- Afterwards search for the four ids and their constants again, CLI and scripts included; no direct comparison may be left
6. **Display preferences**: after a successful clone, `cloneWorkflow` in `src/stores/projects.ts` copies `laneWidths`, `laneHeightWeights`, `hiddenLaneIds`, `laneFilterChipIds` and `hiddenLaneModalFieldsByLane` to the new ids. Pair source and clone lanes by position. If that save fails, the clone stays
7. **Docs**: `feature-map.md`, the Clone tile, the ticket count note, GitHub import, Release and Waits for

## Tests
Names include the ticket number. Close any test window afterwards.

- One shared list of prompt texts with expected results in `server/testdata/`, read by both the TypeScript and the Go test, as `fingerprints.json` is. It includes `in-dev` next to `in-development`, paths, plain-word ids in and out of a lane context, UUIDs, and a clone of a clone
- Both stores (`storage.test.ts` runs on each): no lane id in two workflows, Next Lane, rules, dropped targets, two lanes with one base id, and source lanes, tickets and prompt files unchanged
- `ipcHandlers.test.ts`: lane ids in copied files, source files byte for byte the same, no leftovers after a failed clone
- Go: each refusal of `laneIds`, release and hold lane in a clone
- GitHub import in a clone, and with `github-issues` used by an inactive workflow
- Release and "Waits for" with a clone active, including a workflow switch during a release
- In the app (`bun run test-app --ticket 471 --no-agents`): clone, switch, move a ticket in each workflow, switch back

## Decisions
- **Suffix instead of random ids:** the base id keeps GitHub import, Release and "Waits for" working with no new column in two databases, and ids in prompts stay readable
- **The app makes the ids, also for the API:** it writes the prompt files and the server writes the rows, so both need the same ids before either starts
- **Plain-word ids only in a lane context:** replacing every "idea" would break prompts. A mention outside the listed forms stays as it is
- **All four fixed lanes are in scope:** the ticket names only GitHub Issues, but without the rest a clone would lose Release and "Waits for", which work in clones today
- **Display preferences are copied:** clones have them today because the ids are shared. Without the copy, hidden lanes would reappear
- **Design not needed:** no control, text or layout changes
- **A wait without a picked hold lane, on a workflow without a default one:** ignored while an inactive workflow has that lane, as before
- **Tests that need two workflows with shared lane ids** make one with Copy to board, which keeps the ids until #478
- **A release whose workflow is switched away meanwhile:** its tickets get their closed date when that workflow is opened again, as with any ticket moved to a workflow that isn't open

## Related tickets
- **#474** first: it clears the swimlane links in the same function
- **#478, #479** reuse the helpers of step 1. Both must give a workflow's lanes one common suffix, or a release can't find its target lane
- **#480** No status per workflow. **#481** tickets of the automatic clone
- **#482 "No Workflow" lane:** nothing to do here. Its lane has the fixed id `no-workflow`, no database row, and is in no workflow's lane list, so a clone never sees it

## Out of scope
Everything the ticket lists, and lane ids inside script files or board-wide rules.

## Open questions
None
