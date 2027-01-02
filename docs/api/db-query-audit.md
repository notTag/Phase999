# Database query audit (#335, slice 1)

Every database query shape in use on 2026-12-27, who runs it, and what replaces it in the Go API. The endpoint list at the end is the input for slices 2–6 of `docs/prd/t335-go-backend-api.md`.

- One row per query shape: literals become `?`, and spellings that differ only in column choice share a row.
- `docs/dbQueryList.md` held 5,365 lines when counted. A script split it into 3,819 statements and put each one in exactly one agent row below, so the "Times" columns add up to 3,819. Log entries are free-form, so treat the counts as approximate. They replace the estimates in `docs/research/t329-db-query-patterns.md`.
- **Runs it:** TA = ticket agent, LO = lane orchestrator, LEAD = Lead orchestrator, APP = Electron main or the local web server, CLI = `pt`, SCRIPT = repo script or eval.
- **Verdict:** an endpoint id (E1–E45, listed at the end), *server* (the Go server does it itself, no endpoint), or *remove*.
- Tables marked "any" depend on what the agent was looking at.

## 1. Agent queries, from the log

The log does not name the kind of agent on each line. Nearly all of it is ticket agents; the orchestrators' own queries are in section 2.

### Reads

| Id | SQL shape | Runs it | Tables | Purpose | Times | Verdict |
|---|---|---|---|---|---|---|
| A1 | `SELECT <cols> FROM tickets WHERE project_path=? AND number=?` (or `number IN (…)`) | TA | tickets | Find a ticket's row and id | 269 | E1 |
| A2 | `SELECT <cols> FROM tickets WHERE id=?` | TA | tickets | Reread fields, mostly to check a write landed | 655 | E2; the check reads go away, because writes return the new row |
| A3 | `SELECT agent_run_json` or `json_extract(agent_run_json, ?) FROM tickets WHERE number=?` or `id=?` | TA | tickets | Who owns the run: session id, start time, lane | 182 | E2 |
| A4 | `SELECT id, name[, position, …] FROM swim_lanes WHERE project_path=? ORDER BY position` | TA | swim_lanes | Turn a lane name into an id | 371 | E9 |
| A5 | `SELECT <cols> FROM swim_lanes WHERE project_path=? AND id=?` (or `name=?`) | TA | swim_lanes | Read one lane's settings or prompt | 61 | E9 |
| A6 | `SELECT <cols> FROM tickets WHERE project_path=? AND lane_id=? [ORDER BY updated_at DESC LIMIT ?]` | TA | tickets | List a lane, or borrow a recent ticket as a format example | 40 | E1 with `lane` |
| A7 | `SELECT <cols> FROM tickets WHERE project_path=? [AND title, description, labels_json, images_json or external_links_json LIKE ?]` | TA | tickets | Search a board for duplicates, related tickets or examples | 171 | E1 with `search` |
| A8 | `SELECT max(number) FROM tickets WHERE project_path=?` | TA | tickets | Pick the next number by hand | 9 | remove; E3 assigns it |
| A9 | `SELECT … FROM ticket_lane_visits [JOIN tickets …]` | TA | ticket_lane_visits, tickets | Where a ticket has been | 8 | E2, which includes visits |
| A10 | `SELECT … FROM projects`, `workflows`, `user_settings`, `user_paths`, `project_paths`, `users`, `project_members`, `schema_meta` or the store tables | TA | any | Debug the app itself, mostly on an isolated copy | 173 | remove as an agent query; the app's own reads are in section 3 |

### Writes

| Id | SQL shape | Runs it | Tables | Purpose | Times | Verdict |
|---|---|---|---|---|---|---|
| A11 | `UPDATE tickets SET lane_id=?[, move_to_lane_id=NULL], updated_at=? WHERE id=? [AND lane_id=?] [RETURNING …]` | TA | tickets | Move a ticket | 230 | E5 |
| A12 | The same, plus `description`, `pull_request_*`, `images_json`, `branch_name`, `worktree_path` or `labels_json` | TA | tickets | Hand off: save the result and move together | 101 | E5 with `fields` |
| A13 | `UPDATE tickets SET move_to_lane_id=?, updated_at=? WHERE id=? AND lane_id=?` | TA | tickets | Choose the next lane | 15 | E6 |
| A14 | `UPDATE tickets SET pull_request_url=?[, pull_request_state=?, pull_request_merged_at=?] WHERE id=?` | TA | tickets | Record the pull request | 40 | E4 |
| A15 | `UPDATE tickets SET <description, branch_name, worktree_path, labels_json, images_json, title> WHERE id=? [AND lane_id=?]`, text through `CAST(readfile(?) AS TEXT)` | TA | tickets | Edit fields | 111 | E4 |
| A16 | A15 plus `move_to_lane_id=?` | TA | tickets | Edit fields and choose the next lane | 35 | E4 with `nextLane` |
| A17 | `UPDATE tickets SET checklist_json=? WHERE id=?` | TA | tickets | Tick or replace the checklist | 4 | E4 |
| A18 | `UPDATE tickets SET version=?, lane_id=?, updated_at=? WHERE id=? AND project_path=? AND lane_id=?` | APP; logged by a TA | tickets | The app's release move, same as S11 | 1 | E14 |
| A19 | `INSERT INTO tickets (…) VALUES (…)` or `SELECT …, max(number)+1, … FROM tickets` | TA | tickets | File a ticket (4 for real), or seed a test (7) | 11 | E3 for real tickets; remove the seeding |
| A20 | `UPDATE tickets SET <agent_run_json, full_auto, move_on_complete, project_path> …` | TA | tickets | Fake a run state or re-home rows on an isolated copy | 22 | remove |
| A21 | `DELETE FROM user_paths WHERE kind='scan'`, `INSERT INTO user_paths …`, `UPDATE user_paths …` | TA | user_paths | Point an isolated copy at a scratch folder | 42 | remove; `scripts/test-app.mjs` does it (C6) |
| A22 | `INSERT`, `UPDATE` or `DELETE` on `projects`, `project_members`, `project_paths`, `swim_lanes`, `workflows`, `lane_store`, `user_settings`; one bulk `DELETE FROM tickets` | TA | any | Seed boards and lanes on an isolated copy. A few are app statements quoted by a developer | 57 | remove; the app's own writes are in section 3 |

### Around the writes

| Id | SQL shape | Runs it | R/W | Tables | Purpose | Times | Verdict |
|---|---|---|---|---|---|---|---|
| A23 | `.backup <file>`, `VACUUM INTO ?` | TA | read | all | Safety copy before each write | 390 | remove |
| A24 | `PRAGMA integrity_check` | TA | read | all | Check the file after each write | 443 | remove |
| A25 | `.schema`, `.tables`, `PRAGMA table_info(?)`, `pragma_table_info(?)`, `sqlite_master` | TA | read | schema | Find out column names | 281 | remove; errors list the valid fields |
| A26 | `BEGIN [IMMEDIATE]`, `COMMIT` | TA | write | none | Group writes by hand | 50 | remove; each endpoint is one transaction |
| A27 | `SELECT changes()` | TA | read | none | Did the guarded update match a row? | 33 | remove; a miss is a 409 |
| A28 | `PRAGMA busy_timeout=?`, `PRAGMA foreign_key_check` | TA | read | all | Wait for locks, check references | 7 | remove |
| A29 | `ALTER TABLE projects ADD COLUMN …`, `DROP COLUMN …` | TA; logged while building a feature | write | projects | Schema change | 7 | remove; *server* migrations |

## 2. Queries built into prompts, scripts and evals

### App prompt builders (`src/shared/`)

`<watched>` is `project_path=? AND ((lane_id=? AND json_extract(agent_run_json,'$.laneId')=?) OR number IN (<FOLLOWED>))`.

| Id | SQL shape | Built by | Runs it | R/W | Tables | Purpose | Verdict |
|---|---|---|---|---|---|---|---|
| P1 | `UPDATE tickets SET move_to_lane_id='<lane id>', updated_at=strftime(…) WHERE id=? AND lane_id=?` | `localNextLaneWriteLines`, `agents.ts` | TA | write | tickets | Save the Next Lane rule that matched | E6 |
| P2 | `SELECT number, id, title, lane_id, branch_name, pull_request_url, json_extract(agent_run_json,'$.tabTitle'), description FROM tickets WHERE <watched>` | `ticketStateSection`, `orchestrator.ts` | LO | read | tickets | Poll the lane and followed tickets | E1 with `watchLane` |
| P3 | `SELECT number, id, json_extract(…,'$.laneId'), json_extract(…,'$.sessionId') FROM tickets WHERE <watched>` | `warpTabSection`, `orchestrator.ts` | LO | read | tickets | Find Warp handoff tabs | E1 with `watchLane` |
| P4 | `SELECT number, id, lane_id, json_extract(…,'$.laneId'), json_extract(…,'$.status') FROM tickets WHERE <watched>` | `headlessSection`, `orchestrator.ts` | LO | read | tickets | Is each headless run still running? | E1 with `watchLane` |
| P5 | `SELECT number, id, title, lane_id, json_extract(…,'$.status') FROM tickets WHERE project_path=?` | `leadTicketStateSource`, `orchestrator.ts` | LEAD | read | tickets | State of the whole board | E1 |

### Prompt files and saved prompts

| Id | SQL shape | Where | Runs it | R/W | Tables | Purpose | Verdict |
|---|---|---|---|---|---|---|---|
| P6 | `SELECT number, title, lane_id, branch_name, pull_request_url[, tabTitle][, version], description FROM tickets WHERE project_path=? AND number IN ({{ticket_numbers}})` | `AgentOrchestratorPrompt.md` in `Idea`, `PRD`, `In-Development`, `Merge-Request`, `In-Dev-Env` | LO | read | tickets | Poll a fixed list of tickets | E1 with `numbers` |
| P7 | `SELECT agent_run_json FROM tickets WHERE project_path=? AND number=?` | `Merge-Request/AgentPrompt.md` | TA | read | tickets | Note session and start time before merging | E2 |

- Since #342 no file under `SwimlaneAgentPrompt/` contains SQL: P6 is `{{ticket_state}}` and P7 is written in words. On the API, P1–P5 are CLI commands.
- 20 lanes across 4 boards also store a filled-in orchestrator prompt containing `sqlite3` in `swim_lanes.current_agent_orchestrator_prompt`. Editing the files or the builders does not change those copies.
- **The app default orchestrator prompt** has no SQL of its own. It uses `{{ticket_state}}`, which P2 fills in.
- **Checklist and version:** the ticket asks for their prompt commands, but no prompt builder emits one. Agents write their own (A17), or run `bun run set-version` (C1).

### `pt` CLI (`scripts/pt.mjs`, from #329)

`pt` has no SQL. It calls `StateRepository`, so its queries are section 3 rows.

| Command | Rows | Verdict |
|---|---|---|
| `ticket get`, `ticket agent-run` | S1, S2, S3, S30, S45 | E1, E2 |
| `ticket update`, `ticket pr` | S1, S2, S3, S8, S30, S45 | E4, or E5 with `--to` |
| `ticket move` | S1, S2, S3, S8, S29, S30, S45 | E5 |
| `ticket create` | S1, S2, S5, S6, S7, S30, S45 | E3 |
| `lanes list` | S30, S45 | E9 |

### Scripts and evals

| Id | SQL shape | Where | R/W | Tables | Purpose | Verdict |
|---|---|---|---|---|---|---|
| C1 | `SELECT id, title, version FROM tickets WHERE project_path=? AND number=?`, then `UPDATE tickets SET version=?, updated_at=? WHERE id=?`, in one `BEGIN IMMEDIATE` | `set-ticket-version.mjs` | both | tickets | Set one version on many tickets, all or nothing | E8 |
| C2 | `SELECT count(*) FROM tickets` | `lib/isolated-app.mjs`, used by `scale-test` and `test-app` | read | tickets | Check a copy is complete | stays on SQLite |
| C3 | `.backup ?`, `PRAGMA integrity_check` | `lib/isolated-app.mjs` | read | all | Copy the live database for an isolated run | stays on SQLite |
| C4 | `SELECT … json_extract(agent_run_json,'$.spaceId') FROM tickets WHERE <ticket>` | `test-app.mjs` | read | tickets | Which macOS Space to open on | stays on SQLite |
| C5 | `CREATE TABLE eval_moves`, `CREATE TRIGGER eval_move_log AFTER UPDATE OF lane_id ON tickets` | `evals/harness.ts` | write | eval_moves | Log each move for grading | slice 6: read `ticket_lane_visits` through E2 |
| C6 | `DELETE FROM user_paths WHERE kind='scan'`, `INSERT INTO user_paths … SELECT id,'scan',? FROM users` | `lib/isolated-app.mjs` | write | user_paths, users | Scan a scratch folder only | stays on SQLite |
| C7 | `UPDATE tickets SET number=? WHERE id=?` | `evals/harness.ts` | write | tickets | Give the eval ticket a number no real one has | slice 6: fixture SQL, not an endpoint |
| C8 | `SELECT * FROM tickets WHERE id=?`, `SELECT from_lane, to_lane FROM eval_moves WHERE ticket_id=?` | `evals/harness.ts` | read | tickets, eval_moves | Grade the end state | E2 in slice 6 |
| C9 | `SELECT count(*) FROM tickets WHERE number=? OR project_path LIKE ?` | `evals/harness.ts` | read | tickets | Make sure no eval row reached the live database | E1 in slice 6 |
| C10 | `SELECT id, name, agent_prompt, agent_file_path FROM swim_lanes WHERE project_path=? AND trim(agent_prompt)!=''` | `evals/trackers.ts` | read | swim_lanes | Give eval agents the live lane prompts | E9 |

`scale-report.mjs` only describes these queries. It runs none.

## 3. The app (`StateRepository` and its helpers)

All of these run in APP. Those `pt` also uses are listed above. Method names are in `electron/storage/stateRepository.ts` unless another file is named.

### Tickets

| Id | SQL shape | Method | R/W | Tables | Purpose | Verdict |
|---|---|---|---|---|---|---|
| S1 | `SELECT id FROM tickets WHERE project_path=? AND number=?` | `ticketNumbered` | read | tickets | Number to id | E1 |
| S2 | `SELECT * FROM tickets WHERE id=?` | `readTicketWithProject`, `readTicket`, `writeTicketRow` | read | tickets | Current row before and after a write | E2; inside E4, E5, E16 |
| S3 | `SELECT ticket_id, lane_id, entered_at, left_at, backfilled FROM ticket_lane_visits WHERE <ticket or visible projects> ORDER BY entered_at, id` | `readLaneVisits` | read | ticket_lane_visits, tickets, project_members | Lane times | E2, E15 |
| S4 | `SELECT 1 FROM tickets WHERE project_path=? AND number=?` | `writeTicketRow` | read | tickets | Is the renderer's number taken? | inside E16 |
| S5 | `SELECT COALESCE(MAX(number),0)+1 FROM tickets WHERE project_path=?` | `nextTicketNumber` | read | tickets | Next number | inside E3, E16 |
| S6 | `SELECT full_auto FROM swim_lanes WHERE project_path=? AND id=?` | `laneFullAuto` | read | swim_lanes | A new ticket takes its lane's Full auto | inside E3, E16 |
| S7 | `INSERT INTO tickets (33 columns)` | `insertTicketRow` | write | tickets | Create | E3, E16 |
| S8 | `UPDATE tickets SET (32 columns) WHERE id=?` | `updateTicketRow` | write | tickets | Save an edit or a move | E4, E5, E6, E16 |
| S9 | `INSERT OR IGNORE INTO users (id, name, created_at)` | `ensureAssignee`, `ensureUser`, `addProjectMember` | write | users | Make sure the user row exists | inside E3, E4, E16; *server* at startup |
| S10 | `SELECT project_path FROM tickets WHERE id=?`, `DELETE FROM tickets WHERE id=?` | `deleteTicket`, `deleteTicketRow` | both | tickets | Delete | E7, E16 |
| S11 | `SELECT 1 FROM tickets WHERE id=? AND project_path=? AND lane_id=?`, then the same full-row update as every other move, once per ticket, rolled back unless every row matches | `moveReleasedTickets` | write | tickets | Release | E14 |
| S12 | `UPDATE tickets SET lane_id=?, updated_at=? WHERE project_path=? AND lane_id IN (…)` | `moveOrphanedTicketsToNoStatus` | write | tickets | Re-home tickets after a workflow is deleted | inside E25 |

### Lanes

| Id | SQL shape | Method | R/W | Tables | Purpose | Verdict |
|---|---|---|---|---|---|---|
| S13 | `SELECT 1 FROM swim_lanes WHERE project_path=? AND id=?` | `createSwimLane`, `addLaneFromStore`, `isLaneOnBoard` | read | swim_lanes | Is the lane there? | inside E5, E10, E31 |
| S14 | `SELECT COALESCE(MAX(position),-1)+1 FROM swim_lanes WHERE project_path=? AND is_unassigned=0` | `createSwimLane`, `addLaneFromStore` | read | swim_lanes | Append position | inside E10, E31 |
| S15 | `INSERT INTO swim_lanes (27 columns) ON CONFLICT(project_path,id) DO UPDATE` | `upsertLaneRow` | write | swim_lanes | Create or save a lane | E10, E11, E16 |
| S16 | `SELECT id FROM swim_lanes WHERE project_path=? AND is_unassigned=0 ORDER BY position`, then `UPDATE swim_lanes SET position=? …` once per lane | `reorderSwimLanes` | both | swim_lanes | Reorder | E12 |
| S17 | `DELETE FROM swim_lanes WHERE project_path=? AND id=?` | `deleteLaneRow` | write | swim_lanes | Delete a lane | E13, E16 |
| S18 | `UPDATE swim_lanes SET <present columns> WHERE project_path=? AND id=?` | `updateLaneRow` | write | swim_lanes | Apply a store version | inside E32 |
| S19 | `DELETE FROM swim_lanes WHERE project_path=?`, `INSERT INTO swim_lanes (<present columns>)` once per lane, `UPDATE tickets SET closed_at=NULL … WHERE lane_id IN (<non-closing lanes>)`, `UPDATE projects SET active_workflow_id=?` | `replaceLiveLanes`, `insertLaneRow` | write | swim_lanes, tickets, projects | Swap the board's lanes for another workflow's | inside E23, E25, E40, E41 |
| S20 | `PRAGMA table_info(swim_lanes)` | `insertLaneRow`, `updateLaneRow` | read | schema | Only write real columns from stored JSON | remove; fixed column list in Go |
| S29 | `SELECT * FROM swim_lanes WHERE project_path=? AND id=?` | `lane`, `readLane`, `patchLiveLane`, `liveLaneRow` | read | swim_lanes | One lane | E9 with `id`; inside every lane write |
| S30 | `SELECT * FROM swim_lanes WHERE project_path=? [AND is_unassigned=1] [ORDER BY position, id]` | `lanesOf`, `liveLaneRows`, `laneRowsJson`, `unassignedLaneRowJson`, `cloneWorkflow`, `workflowSummaries`, `hasUnpublishedEdits` | read | swim_lanes | All lanes of a board | E9; inside the workflow endpoints |
| S31 | `SELECT id FROM swim_lanes WHERE project_path=?` | `liveLaneIds` | read | swim_lanes | Lane ids still in use | inside E25 |

### Workflows

| Id | SQL shape | Method | R/W | Tables | Purpose | Verdict |
|---|---|---|---|---|---|---|
| S21 | `SELECT active_workflow_id FROM projects WHERE path=?` | `activeWorkflowId`, `ensureActiveWorkflow`, `workflowSummaries`, `inactiveWorkflowLanes` | read | projects | Which workflow is live | inside E21–E25 |
| S22 | `SELECT name FROM workflows WHERE project_path=? AND id=? AND locked=1` | `lockedWorkflowName` | read | workflows | Workflow lock | inside the lane and workflow writes listed under "Workflow lock per endpoint" in section 5 |
| S23 | `SELECT * FROM workflows WHERE project_path=? AND id=?`, narrower forms `lanes_json` and `1` | `workflowRow`, `activateWorkflow`, `ensureActiveWorkflow` | read | workflows | One workflow | inside E22–E26, E38–E41 |
| S24 | `INSERT INTO workflows (…, position = MAX+1, …)` | `insertWorkflowRow` | write | workflows | Create, clone, recover or add from store | E22, E39 |
| S25 | `UPDATE workflows SET lanes_json=? WHERE project_path=? AND id=?` | `snapshotLanesInto`, `patchStoredLane`, `applyWorkflowStoreEntry`, `unlinkStoredWorkflowLanes` | write | workflows | Save a workflow's stored lanes | inside every lane write, E26, E29, E40, E41 |
| S26 | `SELECT workflow.id FROM workflows JOIN projects ON … active_workflow_id … WHERE project_path=?` | `autoSaveActiveWorkflow` | read | workflows, projects | Find the copy to auto-save | inside every lane write |
| S27 | `UPDATE workflows SET locked=?` or `SET name=? WHERE project_path=? AND id=?`; `SELECT 1 FROM workflows WHERE project_path=? AND lower(name)=lower(?) AND id IS NOT ?` | `setWorkflowLocked`, `renameWorkflow`, `assertWorkflowNameFree` | both | workflows | Lock, rename, unique name | E24; the name check is also inside E22, E39 |
| S28 | `UPDATE projects SET active_workflow_id=?`, `SET default_workflow_id=?`, or `SET default_workflow_id=NULL WHERE … default_workflow_id=?` | `ensureActiveWorkflow`, `setDefaultWorkflow`, `deleteWorkflow` | write | projects | Active and default workflow | E19 for the default; inside E22, E23, E25 |
| S32 | `SELECT id, lanes_json FROM workflows WHERE project_path=? ORDER BY position`, `SELECT default_workflow_id FROM projects WHERE path=?`, `SELECT lanes_json FROM workflows WHERE project_path=?`, `DELETE FROM workflows WHERE project_path=? AND id=?` | `workflowAfterDeleting`, `moveOrphanedTicketsToNoStatus`, `deleteWorkflow` | both | workflows, projects | Delete a workflow and pick the next one | E25 |
| S33 | `SELECT 1 FROM swim_lanes … UNION ALL … tickets … UNION ALL … workflows … LIMIT 1` | `storeDefaultLanesOfUnsavedBoard` | read | swim_lanes, tickets, workflows | Has this board been saved yet? | inside E22 |
| S34 | `SELECT workflow.…, entry.id, entry.updated_at FROM workflows LEFT JOIN workflow_store … WHERE project_path=? ORDER BY position` | `workflowSummaries` | read | workflows, workflow_store | Workflow list with store state | E21, E15 |
| S35 | `SELECT id, name, lanes_json FROM workflows WHERE project_path=?` | `inactiveWorkflowLanes` | read | workflows | Prompt folders other workflows use | E21 with `lanes=full` |
| S36 | `SELECT 1 FROM workflows WHERE display_number=?` | `unusedWorkflowDisplayNumber` | read | workflows | Unused 8-digit number | inside E22, E39 |

### Projects, settings and paths

| Id | SQL shape | Method | R/W | Tables | Purpose | Verdict |
|---|---|---|---|---|---|---|
| S37 | `INSERT INTO projects (15 columns) ON CONFLICT(path) DO UPDATE`, `INSERT OR IGNORE INTO project_members` | `writeProjectRow`, `upsertProject`, `addProjectMember` | write | projects, project_members | Save a scan or an edit, and join the user | E16, E19 |
| S38 | `DELETE FROM projects WHERE path=?` | `writeChanges` | write | projects | Remove a project | E16 |
| S39 | `UPDATE projects SET global_agent_rules_json=?` (or `global_orchestrator_rules_json`, `standing_answers_json`, `variables_json`, `lead_orchestrator_prompt`, or the lead settings columns) `WHERE path=?` | `setGlobalRules`, `setStandingAnswers`, `setVariables`, `setLeadOrchestratorPrompt`, `updateLeadOrchestratorSettings` | write | projects | Board-wide rules, standing answers, variables and Lead settings | E19 |
| S40 | `INSERT INTO user_settings … ON CONFLICT DO UPDATE` | `setSetting`; called by `electron/machines.ts` | write | user_settings | Save a setting | E20, E16 |
| S41 | `SELECT value FROM user_settings WHERE user_id=? AND key=?` | `readSetting`; called by `electron/machines.ts` | read | user_settings | Read a setting | E20, E15 |
| S42 | `INSERT OR IGNORE INTO user_paths` or `DELETE FROM user_paths WHERE user_id=? AND kind=? AND path=?` | `writeChanges` | write | user_paths | Scan folders | E16 |
| S43 | `INSERT OR IGNORE INTO project_paths` or `DELETE FROM project_paths WHERE kind=? AND path=?` | `writeProjectPathChanges` | write | project_paths | Hidden and third-party paths | E16 |
| S44 | `SELECT path FROM user_paths WHERE user_id=? AND kind=?`, `SELECT path FROM project_paths WHERE kind=?` | `readUserPaths`, `readProjectPaths` | read | user_paths, project_paths | The same lists | E15 |
| S45 | `SELECT * FROM projects WHERE path=?` | `readProject` | read | projects | One project | E18 |

### Whole-state load

| Id | SQL shape | Method | R/W | Tables | Purpose | Verdict |
|---|---|---|---|---|---|---|
| S46 | `SELECT projects.* FROM projects JOIN project_members … WHERE user_id=? ORDER BY name` | `readProjects` | read | projects, project_members | Visible projects | E15, E18 |
| S47 | `SELECT * FROM swim_lanes WHERE project_path IN (<visible>)`, `SELECT * FROM tickets WHERE project_path IN (<visible>)` | `readBoards` | read | swim_lanes, tickets, project_members | Every board | E15 |
| S48 | Six more `projects`, `workflows` or `swim_lanes` reads `WHERE … IN (<visible>)`: linked lanes, stored workflows, active workflow, default workflow, global rules, Lead prompt and settings | `readBoards` | read | projects, workflows, swim_lanes, project_members | Board extras | E15 |
| S49 | `SELECT 1 FROM projects LIMIT 1` | `getState` | read | projects | Seed an empty database? | remove; the server creates only the `local` user, and the app saves its seed state through E16 |
| S50 | `SELECT id, name FROM users ORDER BY name` | `readUsers` | read | users | Assignees | E15 |
| S51 | `PRAGMA data_version` | `dataVersion`, `hasExternalChanges` | read | none | Did another process write? | E17 |

### Lane store

| Id | SQL shape | Method | R/W | Tables | Purpose | Verdict |
|---|---|---|---|---|---|---|
| S52 | `SELECT … FROM lane_store ORDER BY lower(name), …`, `SELECT project_path, store_entry_id FROM swim_lanes WHERE store_entry_id IS NOT NULL`, `SELECT project_path, lanes_json FROM workflows WHERE lanes_json LIKE '%store_entry_id%'` | `listLaneStore`, `linkedBoardCountsByEntry` | read | lane_store, swim_lanes, workflows | Store list with linked board counts | E27 |
| S53 | `SELECT * FROM lane_store WHERE id=?` (or `id`, `updated_at`); `SELECT id FROM lane_store WHERE origin_project_path=? AND lane_id=?` | `laneStoreEntryRow`, `laneStoreLinkOf`, `publishTargetEntryId` | read | lane_store | One entry | inside E15, E28, E30–E32 |
| S54 | `INSERT INTO lane_store (…)`, `UPDATE lane_store SET name=…, lane_json=?, … WHERE id=?`, `INSERT INTO lane_store_versions (…)` | `upsertLaneStoreEntry`, `writeLaneStorePayload`, `insertLaneStoreVersion` | write | lane_store, lane_store_versions | Publish or restore | E28, E30 |
| S55 | `UPDATE swim_lanes SET store_entry_id=?, synced_at=?, synced_fingerprint=? WHERE project_path=? AND id=?` | `markLaneSynced` | write | swim_lanes | Link or unlink a lane | inside E28, E29, E31, E32 |
| S56 | `DELETE FROM lane_store WHERE id=?`, `SELECT project_path, id FROM swim_lanes WHERE store_entry_id=?`, `SELECT project_path, id, lanes_json FROM workflows WHERE lanes_json LIKE ?` | `deleteLaneStoreEntry`, `unlinkStoredWorkflowLanes` | both | lane_store, swim_lanes, workflows | Delete an entry and unlink every copy | E29 |
| S57 | `SELECT … FROM lane_store_versions LEFT JOIN projects … WHERE entry_id=? ORDER BY published_at DESC, rowid DESC`, `SELECT * FROM lane_store_versions WHERE entry_id=? AND id=?` | `laneStoreHistory`, `laneStoreVersionRow` | read | lane_store_versions, projects | History | E33; inside E30, E31 |
| S58 | `SELECT DISTINCT lane.project_path FROM swim_lanes JOIN lane_store … WHERE synced_at IS NULL OR updated_at > synced_at`; the same for one board, returning lane ids | `boardsWithLaneUpdates`, `outdatedLinkedLaneIds` | read | swim_lanes, lane_store | What has an update waiting | E34 |
| S59 | `SELECT name FROM swim_lanes WHERE project_path=? AND store_entry_id=?`, `SELECT name FROM swim_lanes WHERE project_path=? AND is_unassigned=0`, `SELECT * FROM swim_lanes WHERE project_path=? AND store_entry_id IS NOT NULL` | `assertEntryNotOnBoard`, `assertPromptFolderFree`, `laneStoreLinksOf` | read | swim_lanes | Already linked, prompt folder in use, link state | inside E15, E31 |

### Workflow store

| Id | SQL shape | Method | R/W | Tables | Purpose | Verdict |
|---|---|---|---|---|---|---|
| S60 | `SELECT … FROM workflow_store ORDER BY lower(name), …` | `listWorkflowStore` | read | workflow_store | Store list | E35 |
| S61 | `SELECT * FROM workflow_store WHERE id=?` (or `1`) | `workflowStoreEntryRow`, `upsertWorkflowStoreEntry` | read | workflow_store | One entry | inside E36, E38–E41 |
| S62 | `INSERT INTO workflow_store (…)`, `UPDATE workflow_store SET … WHERE id=?`, `INSERT INTO workflow_store_versions (…)` | `upsertWorkflowStoreEntry`, `restoreWorkflowStoreVersion`, `recordWorkflowVersion` | write | workflow_store, workflow_store_versions | Publish or restore | E36, E40 |
| S63 | `UPDATE workflows SET store_entry_id=?, synced_at=?, synced_fingerprint=? WHERE project_path=? AND id=?` | `markWorkflowSynced` | write | workflows | Link a workflow | inside E36, E39–E41 |
| S64 | `DELETE FROM workflow_store WHERE id=?`, `UPDATE workflows SET store_entry_id=NULL, … WHERE store_entry_id=?` | `deleteWorkflowStoreEntry` | write | workflow_store, workflows | Delete an entry and unlink | E37 |
| S65 | `SELECT id, published_by_project_path, published_at FROM workflow_store_versions WHERE entry_id=? ORDER BY rowid`, `SELECT lanes_json, prompts_json FROM workflow_store_versions WHERE id=?` | `listWorkflowStoreHistory`, `workflowVersionPayload` | read | workflow_store_versions | History | E38; inside E39, E40 |
| S66 | `SELECT DISTINCT workflow.project_path` (or `workflow.*` for one board) `FROM workflows JOIN workflow_store … WHERE (synced_at IS NULL OR updated_at > synced_at)`, for one board also `AND locked=?` | `boardsWithWorkflowUpdates`, `outdatedLinkedWorkflowIds`, `outdatedLockedWorkflowIds` | read | workflows, workflow_store | What has an update waiting | E42, E47; inside E41, E46 |
| S78 | `UPDATE workflows SET name=?, lanes_json=?, display_number=?, position=…, store_entry_id=NULL, … WHERE project_path=? AND id=?`, `UPDATE swim_lanes SET store_entry_id=NULL, … WHERE project_path=?`, `UPDATE workflows SET position=?, display_number=? WHERE project_path=? AND id=?` | `cloneLockedWorkflow` | write | workflows, swim_lanes | Turn a locked copy into a clone and add the updated original | inside E46 |
| S67 | `SELECT name FROM workflows WHERE project_path=? AND store_entry_id=?` | `assertWorkflowNotOnBoard` | read | workflows | Already on this board? | inside E39 |

### Metrics

| Id | SQL shape | Method | R/W | Tables | Purpose | Verdict |
|---|---|---|---|---|---|---|
| S68 | `SELECT path, name, github_url, EXISTS(<closing lane>), SUM(closed_at >= ?) ×4 FROM projects JOIN project_members LEFT JOIN tickets … GROUP BY path` | `closedTicketMetrics` | read | projects, project_members, swim_lanes, tickets | Closed counts by day, week, month, year | E43 |
| S69 | `SELECT name, github_url FROM projects JOIN project_members …`, `SELECT number, title, closed_at, pull_request_url, pull_request_merged_at FROM tickets WHERE project_path=? AND closed_at IS NOT NULL` | `completedWorkOf` | read | projects, project_members, tickets | Completed work report | E44 |

### Startup, migrations and backups

None of these becomes an endpoint. A migrated database is already at version 12, so the one-time steps don't move to Go.

| Id | SQL shape | Method | R/W | Tables | Purpose | Verdict |
|---|---|---|---|---|---|---|
| S70 | `PRAGMA busy_timeout`, `journal_mode`, `foreign_keys`; `BEGIN IMMEDIATE`, `COMMIT`, `ROLLBACK` | constructor, `openWithoutMigrating`, `transaction` | write | none | Connection setup and transactions | *server* (Postgres transactions) |
| S71 | `SCHEMA_SQL`, `ADDED_COLUMNS` (`PRAGMA table_info`, `ALTER TABLE … ADD COLUMN`), triggers, display number index | constructor, `addMissingColumns` | write | all | Create or extend the schema | *server*, embedded schema files (slice 2) |
| S72 | `SELECT version FROM schema_meta`, `DELETE FROM schema_meta`, `INSERT INTO schema_meta` | `storedSchemaVersion`, `recordSchemaVersion`, `assertSchemaNotOlder`, `assertSchemaNotNewer` | both | schema_meta | Schema version | *server*; the migration command checks it |
| S73 | One-time backfills: `UPDATE swim_lanes SET closes_ticket=1 …`; orchestrator prompt copies (`SELECT` and `UPDATE` on swim_lanes and workflows, `DROP COLUMN`); `INSERT INTO ticket_lane_visits … SELECT … FROM tickets`; `UPDATE workflows SET name=? …`; `UPDATE tickets SET next_lane_rules_json=…, move_to_lane_id=NULL`; `SELECT path FROM projects WHERE active_workflow_id IS NOT NULL` | `seedClosingLanesOnce`, `copyOrchestratorOverridesOnce`, `foldLaneOrchestratorDefaultsOnce`, `backfillLaneVisitsOnce`, `renameLegacyDefaultWorkflowOnce`, `moveTicketNextLaneIntoRulesOnce`, `autoSaveActiveWorkflowsOnce` | both | swim_lanes, workflows, tickets, ticket_lane_visits, projects | Upgrade old files | remove; SQLite only |
| S74 | Every launch: `PRAGMA foreign_key_check`, `DELETE FROM <table> WHERE rowid=?`, `DELETE FROM ticket_lane_visits WHERE ticket_id NOT IN (…)`; `SELECT` and `UPDATE` for unnumbered workflows; `INSERT INTO lane_store_versions … SELECT`, `SELECT * FROM workflow_store WHERE NOT EXISTS (…)`; `UPDATE tickets SET images_json=replace(…)` | `removeRowsOfDeletedProjects`, `removeLaneVisitsOfDeletedTickets`, `numberUnnumberedWorkflows`, `backfillLaneStoreVersions`, `backfillWorkflowVersions`, `moveLegacyAttachmentPaths` | both | all | Repair rows older versions left behind | remove; the migration refuses a file that still needs these repairs, and foreign keys keep Postgres clean |
| S75 | `INSERT OR IGNORE INTO user_settings` for the default orchestrator prompt | `seedAppDefaultOrchestratorPrompt`, `upgradeUntouchedAppDefaultOrchestratorPrompt`, `appDefaultOrchestratorPrompt` | both | user_settings | Seed and upgrade the default prompt | E20; the prompt text stays in TypeScript, so the app writes it |
| S76 | `VACUUM INTO ?`, `PRAGMA journal_mode` | `backUpNow`, `snapshotIfStale`, `backUpLegacyDatabase`, in `electron/storage/snapshots.ts` | read | all | Snapshots | remove; `pg_dump` |
| S77 | `PRAGMA busy_timeout`, `VACUUM INTO ?`, `PRAGMA integrity_check`, `SELECT count(*) FROM tickets` | `copyDatabase`, `assertCompleteCopy`, in `electron/userDataMigration.ts` | read | tickets | Copy the Project999 folder to Phase999 | stays on SQLite |

## 4. Patterns

### Near-duplicates that become one endpoint

1. **Find a ticket** (A1, A2, A3, A9, P7, C8, S1, S2): 1,114 logged reads. Agents look up the id, then read by id. E1 takes project and number and returns the whole ticket with its run parsed, so the second read goes away.
2. **List tickets** (A6, A7, P2–P6, S47): one endpoint with filters. P2, P3 and P4 are the same query with three column lists.
3. **List lanes** (A4, A5, C10, S29, S30): 432 logged reads, mostly to turn a name into an id. Moves accept a name, so most of these go away.
4. **Edit fields** (A14–A17, S8): one `PATCH`. Column combinations in the log are arbitrary, so a separate endpoint per field would not help.
5. **Project columns** (S28, S37, S39): several methods each update a few `projects` columns. One `PATCH`.

### Reads that go together

1. **Ticket, run and lane visits** (A1, A3, A9): one response from E1 or E2.
2. **An orchestrator pass** (P2 with P3 or P4): one E1 call with `watchLane` and `numbers`.
3. **Whole state** (S3, S34, S44, S46–S50, S53, S59): about 15 statements plus extra per board. `GET /v1/state` reads them in one snapshot. The app reads this state after most workflow and store writes.

### Writes that must be atomic

1. **Move** (A11, A12): 331 logged moves. Of the 230 plain ones, 50 had no lane guard and 153 did not clear `move_to_lane_id`. The endpoint always clears it, along with the other landing rules in section 5. It checks the lane only when `from` is sent, so agent prompts must always pass `--from`.
2. **Move with fields** (A12): 101 times. Saving the result and moving separately can start the next agent before the result is there.
3. **Create** (A19, S5–S7): number, Full auto default and insert.
4. **Release** (S11) and **bulk version** (C1): all tickets or none.
5. **Lane edits** (S15–S17 with S22, S25, S26): check the lock, change the lane, save the active workflow's copy.
6. **Workflow swap, delete, restore and update** (S12, S19, S25, S28, S32): lanes, tickets and project columns together.
7. **Publish** (S54 with S55, S62 with S63): entry, version and link.
8. **Save state** (S7, S8, S15, S37, S40, S42, S43): one set of changed rows.

### Who calls what

| Caller | Needs | Endpoints |
|---|---|---|
| Ticket agent | Read and write tickets, read lanes | E1–E6, E8, E9 |
| Lane orchestrator | Read tickets | E1, E2, E9 |
| Lead orchestrator | Read tickets | E1, E2, E9 |
| App | Everything | E1–E45 |
| Scripts and evals | Bulk version, read tickets and lanes | E1, E2, E8, E9 |

This gives three permission groups for later: *read board*, *edit tickets* and *full*. Agents never need to delete tickets, edit lanes or workflows, or change settings.

### SQL agents should stop running

- **Safety steps around each write** (A23, A24, A26, A27): 916 statements, 24% of the log.
- **Schema probes** (A25): 281. Agents still guess wrong: 30 logged queries name `pr_url` or `github_pr_url`, which don't exist.
- **Test seeding** (A20, A21, A22, and 7 of A19): about 125 statements on isolated copies. They belong in `scripts/test-app.mjs`.
- **Hand-numbered inserts** (A8, A19): can collide with a ticket the app creates at the same moment.

## 5. Where the PRD needed correcting

1. **#329 is done, and `pt` is merged.** There is nothing to close. Slice 3 keeps `pt`'s command names and options and adds the missing ones: `ticket list`, `ticket checklist`, `ticket version`. `ticket update --next-lane` already does what the PRD called `ticket next-lane`.
2. **Loading a board does not move tickets.** `normalizeBoard` in `src/shared/board.ts` shows a ticket with a missing lane under No status, but `keepParkedLaneIds` keeps the stored lane on save. The server must return the stored `lane_id` unchanged. Moving it would lose the lane a later workflow swap brings back.
3. **A move clears more than `move_to_lane_id`.** `ticketLandedInLane` also clears `ready_lane_id`, and clears `next_lane_rules_json` when its rule is unconditional. `StateRepository.moveTicket` also refuses a move to the lane the ticket is already in.
4. **The release move follows those rules since #344.** `moveReleasedTickets` (S11) used to set only version, lane and `updated_at`, so a released ticket kept an old next lane. E14 lands tickets like E5.
5. **Some store calls need prompt files between two database steps.** Publish sends prompt text. Add, restore and update write the prompt files, read them back and store a fingerprint of the result. The endpoint returns the prompt text. The server can only compute the same fingerprint if the client writes that text exactly, so slice 4 must test this. Clone also needs files: `cloneWorkflow` copies the prompt files inside its transaction and stores the new paths, so E22 must receive the copied path of each lane, or the clone would share its source's files.
   Get update and restore (E32, E40, E41) first read the current prompt files to detect unpublished edits. The client must send that text with the request, and the server must check it before applying anything, or a local edit is overwritten.
6. **The data folder was renamed.** The path is now `Phase999/phase999.sqlite`. Until the renamed app first runs, the live file is still `Project999/project999.sqlite`. The migration command takes a path, but refuses a file whose `images_json` still points into `Project999/attachments`. Opening it in the current app once rewrites those paths (S74).
7. **0/1 flags can't become booleans.** Stored lane payloads hold raw lane rows and `synced_fingerprint` hashes them, so the flags stay integers.
8. **Store history relies on SQLite's `rowid`** (S57, S65). Both version tables need a sequence column in Postgres.

### Workflow lock per endpoint

| When the workflow is locked | Endpoints |
|---|---|
| Refuse with 409 | E10–E13, E25, E26, E31, E40; E24 for a rename; E32 and E41 with `force` |
| Skip quietly | E16 skips the board's lane changes and saves the rest; E32 and E41 without `force` do nothing |
| The only case it acts on; skips an unlocked one | E46 |
| Not checked | E14, E19, E20, E22, E23, E28–E30, E36, E37, E39; E24 for lock and unlock |

### Tickets filed from this audit

- Slices 2–6: #338, #339, #340, #341, #342
- #343 — `test-app` options to seed tickets, lanes and run state (A19–A22)
- #344 — a released ticket keeps its old next lane (S11). Fixed

## 6. Endpoints

Projects are identified by path, sent as `project` in the query or body. "From" names the rows or pattern each one comes from. Every write is one transaction and returns the new row.

| Id | Method and path | Does | From |
|---|---|---|---|
| E1 | `GET /v1/tickets` | List by `project` and any of `number`, `numbers`, `lane`, `watchLane`, `search`, `fields`, `limit`. `watchLane` with `numbers` returns the union, as `watchedTicketsWhere` does; other filters narrow | A1, A6, A7, P2–P6, C9, S1 |
| E2 | `GET /v1/tickets/{id}` | One ticket with run and lane visits | A2, A3, A9, P7, C5, C8, S2, S3 |
| E3 | `POST /v1/tickets` | Create; the server picks the number | A8, A19, S5, S6, S7 |
| E4 | `PATCH /v1/tickets/{id}` | Edit any field; optional `nextLane` and description append | A14–A17, S8 |
| E5 | `POST /v1/tickets/{id}/move` | `to`, optional `from`, optional `fields` | A11, A12, S8, S13 |
| E6 | `PUT /v1/tickets/{id}/next-lane` | Set the next lane, optional expected lane | A13, P1, S8 |
| E7 | `DELETE /v1/tickets/{id}` | Delete | S10 |
| E8 | `POST /v1/tickets/version` | One version on many tickets, all or nothing | C1 |
| E9 | `GET /v1/lanes` | A board's lanes, optional `id` | A4, A5, C10, S29, S30 |
| E10 | `POST /v1/lanes` | Add a lane at the end | S13, S14, S15 |
| E11 | `PATCH /v1/lanes/{laneId}` | Edit a live lane | S15, S29 |
| E12 | `PUT /v1/lanes/order` | Reorder | S16 |
| E13 | `DELETE /v1/lanes/{laneId}` | Delete a lane | S17 |
| E14 | `POST /v1/releases` | Version and move released tickets, all or nothing | A18, S11 |
| E15 | `GET /v1/state` | Full load in one snapshot | S3, S34, S41, S44, S46–S50 |
| E16 | `POST /v1/state/changes` | One set of changed rows | S4, S7, S8, S10, S15, S17, S37, S38, S40, S42, S43 |
| E17 | `GET /v1/events` | Change stream | S51 |
| E18 | `GET /v1/projects` | Visible projects, optional `path` | S45, S46 |
| E19 | `PATCH /v1/projects` | Notes, priority, status, global rules, standing answers, Lead settings, default workflow | S28, S37, S39 |
| E20 | `GET` and `PUT /v1/settings/{key}` | One setting | S40, S41, S75 |
| E21 | `GET /v1/workflows` | A board's workflows, optional full lanes | S21, S34, S35 |
| E22 | `POST /v1/workflows` | Create empty, clone (with the copied prompt paths), or store the default | S24, S33, S36 |
| E23 | `POST /v1/workflows/{id}/activate` | Swap the board to this workflow | S19, S23, S25 |
| E24 | `PATCH /v1/workflows/{id}` | Rename, lock or unlock | S27 |
| E25 | `DELETE /v1/workflows/{id}` | Delete, re-home tickets | S12, S19, S31, S32 |
| E26 | `PATCH /v1/workflows/{id}/lanes/{laneId}` | Edit a lane in a named workflow, live or not | S15, S23, S25 |
| E27 | `GET /v1/lane-store` | List entries | S52 |
| E28 | `POST /v1/lane-store` | Publish a lane | S53, S54, S55 |
| E29 | `DELETE /v1/lane-store/{id}` | Delete and unlink | S55, S56 |
| E30 | `POST /v1/lane-store/{id}/versions/{versionId}/restore` | Restore a version | S54, S57 |
| E31 | `POST /v1/lane-store/{id}/add` | Add to a board, optional version | S13, S14, S57, S59 |
| E32 | `POST /v1/lanes/{laneId}/store-update` | Get the update; takes the current prompt text; `force` overwrites local edits | S18, S53, S55 |
| E33 | `GET /v1/lane-store/{id}/versions` | History | S57 |
| E34 | `GET /v1/lane-store/updates` | Boards and lanes with an update waiting | S58 |
| E35 | `GET /v1/workflow-store` | List entries | S60 |
| E36 | `POST /v1/workflow-store` | Publish: overwrite or new | S61, S62, S63 |
| E37 | `DELETE /v1/workflow-store/{id}` | Delete and unlink | S64 |
| E38 | `GET /v1/workflow-store/{id}/versions` | History | S65 |
| E39 | `POST /v1/workflow-store/{id}/add` | Add to a board, optional version | S24, S63, S65, S67 |
| E40 | `POST /v1/workflows/{id}/store-restore` | Restore a version; takes the current prompt text | S19, S62, S65 |
| E41 | `POST /v1/workflows/{id}/store-update` | Get the update; takes the current prompt text; `force` overwrites local edits | S19, S25, S63, S66 |
| E42 | `GET /v1/workflow-store/updates` | Boards and workflows with an update waiting | S66 |
| E43 | `GET /v1/metrics/closed` | Closed counts | S68 |
| E44 | `GET /v1/metrics/completed` | Completed work of one project | S69 |
| E45 | `POST /v1/projects/members` | Add a member. Only tests call it today, so build it with multi-user | S9, S37 |
| E46 | `POST /v1/workflows/{id}/store-clone` | Keep a locked copy that is behind as a clone and add the updated original | S19, S24, S25, S63, S66, S78 |
| E47 | `GET /v1/workflow-store/locked-updates` | Boards and locked workflows with an update waiting, apart from E42 because older apps would try a normal update | S66 |

### `StateRepository` methods the app and `pt` call

| Methods | Endpoint |
|---|---|
| `ticketNumbered`; `createTicket`; `updateTicket`; `moveTicket`; `deleteTicket` | E1; E3; E4; E5; E7 |
| `lane`, `lanesOf`; `createSwimLane`; `updateSwimLane`; `reorderSwimLanes`; `deleteSwimLane` | E9; E10; E11; E12; E13 |
| `moveReleasedTickets` | E14 |
| `getState`, `peekState`, `scanDirectories`; `saveState`; `hasExternalChanges` | E15; E16; E17 |
| `readProject`; `updateProject`, `setGlobalRules`, `setStandingAnswers`, `setLeadOrchestratorPrompt`, `updateLeadOrchestratorSettings`, `setDefaultWorkflow` | E18; E19 |
| `readSetting`, `setSetting` | E20 |
| `workflowSummaries`, `inactiveWorkflowLanes`, `isActiveWorkflowLocked`; `createEmptyWorkflow`, `cloneWorkflow`, `ensureWorkflow`; `activateWorkflow`; `renameWorkflow`, `setWorkflowLocked`; `deleteWorkflow`; `updateWorkflowLane` | E21; E22; E23; E24; E25; E26 |
| `listLaneStore`; `publishLane`; `deleteLaneStoreEntry`; `restoreLaneStoreVersion`; `addLaneFromStore`; `pullLaneUpdate`, `forceLaneUpdate`; `laneStoreHistory`; `boardsWithLaneUpdates`, `outdatedLinkedLaneIds` | E27; E28; E29; E30; E31; E32; E33; E34 |
| `listWorkflowStore`; `publishWorkflow`; `deleteWorkflowStoreEntry`; `listWorkflowStoreHistory`; `addWorkflowFromStore`; `restoreWorkflowStoreVersion`; `pullWorkflowUpdate`, `forceWorkflowUpdate`; `boardsWithWorkflowUpdates`, `outdatedLinkedWorkflowIds`; `cloneLockedWorkflow`; `outdatedLockedWorkflowIds` | E35; E36; E37; E38; E39; E40; E41; E42; E46; E47 |
| `closedTicketMetrics`; `completedWorkOf` | E43; E44 |
| `backUpNow`, `snapshotsDirectory`, `hasBaseline`, `close` | none: backups are `pg_dump`, the rest is client state |
| `upsertProject`, `addProjectMember` | E16, E45; only evals and tests call them |
