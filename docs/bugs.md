# Bugs

## Found Patterns

- Raw IPC error text reaches the user (#239, #263, #309, #383). Each catch block had to strip the `Error invoking remote method` prefix itself. Fixed in #311: `invoke` in `electron/preload.cts` strips it once for every call, and a test fails if a bridge method calls `ipcRenderer.invoke` directly.
- Renderer and main apply different rules to the same action (#263, #309; #391: the terminal and the Release dialog looked for the token and the tag in different places). One offers something the other then refuses. Mitigation: #312, use main's running-agents check for the workflow actions that stay blocked.
- A lane id alone does not name a workflow, because clones share lane ids (#308, both causes and the review finding below). A window that has not refreshed can write to the wrong workflow. Mitigation: #313, send the workflow id with every lane write and refuse stale ones. #471 gives every new clone lane ids of its own, so such a write finds no lane there; workflows added from the store (#478) and older clones (#479) still share ids.
- Workflows on one board share prompt files (by lane name) and machine choices (by lane id), so a change made through one shows up in another (#308 clones, #321 review: both get around the workflow lock; #351: a leftover folder refused a whole workflow; #472 review: a publish would have replaced another workflow's prompt; #474: a clone's lanes kept the source's published swimlane links). Mitigation: #323, decide whether each belongs to the workflow or the board.
- UI state outlives the context it was set in (#319 Settings open flag kept across screens, #331 Settings size kept across window sizes, #332 review: page-load error kept after the page opened, #365 review: cancelled flag kept after stepping to another lane, #362 review: selection anchor kept on a ticket Auto Run had just launched, #385 review: a listed row treated a restarted agent as finished, #342 review: an open web tab kept the old ticket backend after a switch). Mitigation: re-check kept state against the current screen and window before using it. The other kept widths were checked in #331 and are already bounded: ticket and lane modals by CSS `max-width`, the graph side panel re-clamped when the window shrinks. No ticket needed.
- A lane move written outside `ticketLandedInLane` skips the landing rules (#335 audit: the release move kept an old next lane, and 153 of 230 plain agent SQL moves did not clear `move_to_lane_id`). A leftover next lane can send the ticket on again later. Mitigation: #344 fixed the release move, #339 gives agents one move endpoint that always applies the rules, #368 clears the used next lane in the database on every move.
- A side effect runs before the save it depends on succeeds (#397 review: a variable row counted as saved, and was dropped, when its save failed; #330 review: hiding a filter control cleared its filter even when the preference save failed, in both the new right-click menu and Display; #425 review: accepting a proposed prompt change said it was accepted when the save had failed). `store.persist` returns `false` instead of throwing, so a caller that ignores the result carries on. Fixed in #350: a failed whole-state save is tried three times, and the side effects next to it run at once and stay. Gate a side effect on the result only when running it early could lose text, as saving the orchestrator prompt as app default does.
- Theme-dependent visuals checked in one theme or one size only (#307 icon garbled at small sizes, #322 → #327 row hover invisible in Theme+ and Gruvbox). Mitigation: #349, a contrast test over every theme for state tokens against the surfaces they sit on.
- A name copied as text goes stale when the thing it names is renamed (#355: "In Dev Env" in saved lane prompts and prompt files; #327: nobody could tell which lane that was). Mitigation: name lanes with the prompt tokens plus the id. #368 covers the two agent prompts that still name the next lane as text.
- A settings editor with its own copy of a value treats its own earlier save as an outside change (#356 review, also in the Lead Orchestrator and global rule editors). Overlapping saves bring back older text, and a failed save looks stored. Mitigation: #369, `useSavedCopy` ignores updates while saves are pending, then syncs to what is stored. Use it for any new editor that holds its own copy.
- A window holding old state writes it back over newer data (#308: a window that has not refreshed writes to the wrong workflow; #348 and #361: a save put an agent's lane move back; #435 review: a stepper counted on from a number another window had changed; #449 review: a save built before a restore would have trashed the ticket again; #482 review: Cancel in the ticket window sent back a Next Lane after the ticket had moved to a lane that refuses one). Mitigation: #361 stops internal reads from marking outside edits as seen, #313 refuses lane writes from a stale window.
- Several writers share the main checkout (#352: the dev watcher restarted the app during a build; #353 review: a pull can change files during a build, and packages are not installed after a merge; #370: orchestrators' uncommitted notes blocked pulls and releases; #401: opening a lane's settings wrote empty prompt files that blocked a release). Mitigation: #375, build in a temporary worktree at the tagged commit. #370 moved orchestrator notes outside the repo. #401 writes a prompt file only when it has text, #424 adds `{{notes_folder}}` so the query log can move out of the repo too.
- A save sends a whole object copied before an earlier save finished, so the later one undoes the earlier (#363 review: the window choice could erase a headless orchestrator record; same family as #356; #392 review: a check decided from the board as it was before the save queue ran, in three cases; #411 review: a second lane resize undid the first; #418 review: a checked ticket moved while the next one was checked; #425 review: a second quick Dismiss brought the first file back). Mitigation: for a check, copy the values it read into the conditional write and run checks one at a time, as `releaseFinishedWaits` does. For preferences, fixed in #377: `saveBoardPreferences` takes an update function and runs it on the current preferences inside the save queue. An update that runs on current data turns a one-way action built on a toggle into an undo (#377 review: Hide chosen twice brought a lane back), so a one-way action returns the current value when nothing is left to do. No ticket needed: the three Hide actions are fixed.
- An in-progress flag lives in one window's memory while the run it guards is saved for every window (#378 review: a second window could end runs still launching; #241: a headless run stays running when its window misses the result). Mitigation: save the state on the run, as #378 does with `launchedAt`. #381 covers the remaining launch and kill flags, #384 the resume flag (#372 review). Main-process memory has the same limit (#359 review: the app and `bun run web` share tickets but not processes, so a kill from the other copy said "killed" while the agent ran on). #359 saves the launching app's start time on the run; the Stop script ticket filed from that review covers scripts. The reverse also happens: the browser page kept showing "Waiting to start" after the server had dropped its queue (#403 review). The page now sends its waiting tickets again when it reconnects.
- Code that relied on SQLite answering at once breaks when storage takes time (#341 review: saves before the first load, during a reload, after a lost answer and at quit; #450 review: a list read overtook a queued move; #449 review: a lost answer left the attachments of tickets deleted forever; #357 review: a restore that was saved showed as failed, and a list read before a restore put the row back). Mitigation: a new storage call needs a test with a slow, failed or lost answer, using the proxy in `electron/storage/apiStorage.api.test.ts`. No ticket needed: the pattern only exists on the API, and #341 fixed the known cases.
- A rule written again in Go drifts from the TypeScript one (#339 review: a blank append and a lane no longer on the board were refused; #338 review: rows SQLite accepts were refused; #340 review: `[] [...]` in stored lanes was read as an empty list). Mitigation: put each shared case in `scripts/ticket-cli-suite.mjs`, which runs against both CLIs. No ticket needed: CI runs it.
- Killing a local `ssh` leaves the git command running on the machine (#383: the first fetch can overlap its retry; #389 review: a retry could accept a half-cloned repository). Mitigation: treat a cut-off remote command as still running. #408 clones into a temporary folder and renames it when done.
- One action's message wipes another's, because the store has a single `error` and a single `notice` slot that every save and scan resets (#386 review: three cases). Mitigation: #399, keep an error until it is dismissed or the same action succeeds.
- A lane hidden by the active workflow is missing from the board, so a lookup falls back to No status or an old copy (#396 review, both findings; #392 review: a wait in a hidden lane was cleared without starting its agent; #418 review: a start request was refused before the board had opened on its default workflow; #471 review: a GitHub pull and a wait misjudged tickets of the workflow that wasn't active). Mitigation: #400, handle a hidden lane as its own case in the remaining lookups.
- The same terminal tab is identified by different properties in different places (#275, #299, #378, #385 review: Ghostty tabs are listed by name but closed by title override; #442 review: a title that isn't listed means "unknown" outside Terminal, so a requested start never opens a missing orchestrator; #457 review: a shell wrapper's own `--name` hid the orchestrator's name from the process check). One place then calls a live tab gone, or can't call a missing one gone. Mitigation: #387, one matching rule per terminal; #457 for the orchestrator.
- A release rule trusts the tags in the local checkout, which can miss tags made on another machine (#391 review: the dialog said there was no tag; #390 review: a ticket got a later version than the one it shipped in). Mitigation: fetch the tags a check depends on first. Both are fixed; no ticket needed.
- A check for "is it already running" looks at one way of starting only (#380 review: an orchestrator script could run in a tab and headless at once; the same gap exists for orchestrator agents; #457 review: a requested start would have opened a second orchestrator beside a headless one; #458: only a requested start saved that the user took it out of the queue). Full auto always opens a terminal, so a headless lane meets both. Mitigation: check the tab and the saved headless run together, as `isOrchestratorScriptRunning` does. #423 covers orchestrator agents.
- A saved prompt holds a pasted copy of something the app generates, so an app fix does not reach it (#390: the ticket query; #355: lane names). Mitigation: use the prompt tokens (`{{ticket_state}}`, `{{database_path}}`, `{{project_path}}`). No ticket needed.
- An eval check keeps a rule the lane prompts have dropped or never had (#434: the sync check still expected #175's old autosave, and `in-development/basic` wants a `worktree_path` no prompt asks for; #432: two cases contradict their lane prompts). Evals are opt-in, so nobody sees it until the next run. Mitigation: #432 fixes the remaining cases. After a prompt change, run that lane with `EVAL_LANE`.
- Auto Run refuses a busy lane without a word: `autoRunLane` returns `false` while the lane is launching, so every caller has to check first (#392 review: Run ended a wait without starting an agent; #403 review: ▶ Run took a ticket out of the start queue without starting it). Fixed in #437: Run claims the lane with `withClaimedLane` before it changes a ticket, and the claim is the only place that refuses.
- A run is told apart by a field that changes while it is still the same run, or read before its launch is saved (#410 review: `at` is rewritten when a run ends, and the run is saved before its tab opens). Mitigation: compare `startedAt` and `sessionId`, as `isSameRun` does, and wait for `launchedAt` before judging the tab. No ticket needed: #410 was the only new caller.
- An argument added to one bridge is dropped by the other, and nothing complains: TypeScript accepts a function that takes fewer parameters, and store tests mock the API above both bridges (#436 review: the desktop app fetched origin for every queued ticket). Mitigation: `electron/preload.test.ts` compares the argument counts of both bridges. No ticket needed.
- A held key acts on the control that focus lands on next (#425: a held Enter on Accept and Dismiss, #440 review: closing a lane's settings with a held Enter would have opened them again; #358 review: a refused Restore started again and again). #470 review: a held Enter on Dirs closed the window it had just opened. Fixed in #459: one rule in `src/heldEnter.ts` ignores a repeated Enter on every button and section heading, so a new button needs nothing. Mark a button that should repeat with `data-repeats-while-held`.
- A prompt asks for something the app or the agent's settings don't allow (#451 review: an hour of waiting in a run the app ends after 30 minutes, a look at every check for an orchestrator that never polls, a wait that ended with the process Resume replaces). Mitigation: build the sentence from the same constant or setting the app uses, as `HEADLESS_RUN_LIMIT_MINUTES` does, and test each combination. No ticket needed: the known cases are fixed.
- Dialogs each handle the click outside themselves, so a fix in one leaves the others (#470 review: selecting text and letting go outside closed the window; the ticket, new ticket, lane settings and Questions windows had the fix). Mitigation: #473, use `useBackdropPress` in the rest.
- Branches append to the end of the same log, and a merge folds their identical last lines into one, so an entry loses its last query and closing code fence (#448 review; 13 older blocks in `docs/dbQueryList.md` were never closed either). Mitigation: after merging `main`, check the end of the entry before yours. #424 lets the query log move out of the repo, which ends these merges. No new ticket needed.

## #459 — Holding Enter reopened the dialog it had just closed (2027-01-01)

- Holding Enter on × in Active Sessions, Questions or Trash closed the window and opened it again, over and over. Holding it on Cancel in an Active Sessions close question asked the question again. Cause: closing puts focus back on the button that opened the window, and the held key then pressed that button. Fix: a held Enter activates a button or section heading once, anywhere in the app. − and + steppers still repeat. The separate handlers on single buttons are gone.
- Tests: `src/heldEnter.test.ts`, `src/views/BoardView.test.ts`, `src/views/DashboardView.test.ts`, `src/components/board/OpenTabModal.test.ts`, and a held Enter in the running app

## #472 — Workflow update review findings (2027-01-01, never released)

- When an update failed and one of its prompt files had disappeared meanwhile, the rollback stopped there: the remaining files weren't put back, and the real error was hidden. Cause: the rollback reads each file before it writes it, and a missing file made that read fail. Fix: a missing file counts as changed and is written again.
- A publish could replace the prompt of another workflow on a linked board, when lanes with the same name shared a prompt file. Cause: the unpublished-edits check, now gone, had also protected that file. Fix: the linked lane moves to its own folder.
- A publish could write through a prompt file that links outside the scan directories. Cause: the same removed check, and only the path's text was checked. Fix: the real location is checked before every write.
- On the API store, an update from an old list could replace edits made after the copy was already updated. Fix: check again right before the update.
- Tests: `electron/ipcHandlers.test.ts`, `electron/storage/storage.test.ts`

## #374 — Un-hide review finding (2027-01-01, never released)

- Un-hiding could bring back an old status after the status of a hidden project was changed through the API, which leaves the saved status as it was. Cause: the saved status was used even when the current one wasn't Hidden. Fix: it is used only for a project whose status is Hidden.
- Test: `src/stores/projects.test.ts`

## #437 — Auto Run refused a busy lane without saying why (2027-01-01)

- Run on a lane that was still starting agents did nothing and showed no message. Cause: both launches returned `false` when the lane was busy. Fix: one claim per lane, which refuses with a message.
- A ticket could lose its wait, its place in the start queue and its checkmark without getting an agent. Cause: Run changed the ticket first and the lane was only marked busy later, inside the launch. Fix: Run claims the lane first and holds it until the launch is over.
- An error while Run read the prompt files was shown nowhere. Fix: it shows in the error banner, and the lane is freed.
- Leaving the board while Run prepared could mix in the next board's lanes and prompts. Fix: Run keeps the board it was pressed on.
- Tests: `src/stores/agentRuns.test.ts`, `src/views/BoardView.test.ts`

## #465 — Lane change slide review findings (2026-12-31, never released)

- A card fading in at its new place turned solid at once when another ticket entered or left that lane. Cause: the fade and the make-room motion shared one animation id, and starting the second cancels the first. Fix: an id each.
- The sliding card's shadow and #466's agent glow both used the card's `::after`, so merging the two would have dropped one. Fix: the shadow is an element of its own.
- Tests: `src/components/board/useLaneChangeSlide.test.ts`

## #466 — Active session setting review findings (2026-12-31, never released)

- The outer edge of a lane's scrollbar resized the lane instead of scrolling it, with either look. Cause: the lane body grew 8px to fit the glow and slid under the resize handle. Fix: the handle sits 2px further out and ends where the lane body does.
- Dragging a hovered card with the glow could show the glow at its grown size around a card at its resting size. Cause: the glow's own `transition` came later in `board.css` than the `.ticket-at-rest` rule with the same weight. Fix: the glow's at-rest rule turns its transition off too.

## #349 — Theme tokens had no contrast check across themes (2026-12-31)

- A state color could be invisible in some themes and ship, because colors were checked in one theme (#322 → #327: row hover at contrast 1.00 in Theme+ and Gruvbox). Fix: a test measures row hover, hover, selection and text on accent in every theme of the package, and fails on a new or worse failure.
- Row hover in Dark High Contrast was 1.31, just under the 1.32 floor. Fix: dark `--color-row-hover` goes from 13% to 14%.
- Review finding: the test first left out `--color-surface-overlay`, the background of Settings and the menus, where hover is at 1.00 in Gruvbox and Theme+. Fix: hover, row hover and selection are measured there too.
- Not fixed here: #464, the 23 theme and token pairs that were already below their floor. The test lists them.
- Tests: `src/styles/themeContrast.test.ts`

## #343 — test-app options review findings (2026-12-31, never released)

- The docs said `--no-agents` stops anything from starting an agent, but the Lead orchestrator and Resume don't look at a lane's runner, so both still open a real agent when used by hand. Fix: the docs name them.
- The PRD said a relative `--seed` path starts at the current folder, but `bun run` starts the script at the checkout's root. Fix: the docs say so.
- No new pattern found.

## #358 — Archived projects review finding (2026-12-31, never released)

- Holding Enter on Restore for a project that can't be restored started the restore again and again, because focus returns to the same button. Fix: a held key no longer repeats on Restore, or on Dirs and "⋯", which get focus after the last restore.
- Tests: `src/views/DashboardView.test.ts`, and a held Enter in the running app

## #344 — A released ticket kept its old next lane (2026-12-31)

- The Release dialog's move set only version, lane and `updated_at` on SQLite, so a ticket in Done could still point at a lane it had been through. Cause: its own `UPDATE` instead of `ticketLandedInLane`. Fix: it lands tickets like every other move. Tickets released before the fix keep their old next lane until they are moved again.

## #357 — Trash dialog review findings (2026-12-31, never released)

- A restore or delete that was saved, but whose answer got lost, was reported as failed and kept its row. Fix: the dialog reads the trash again after a failed action.
- A list read before another row's restore finished put that row back. Fix: tickets that left while the list loaded are kept out of it.
- After Empty trash it could say the trash is empty while a ticket deleted meanwhile was in it. Fix: it reads the trash again.
- It said "The list was reloaded" when the reload had failed. Fix: only said when it worked.
- It told the user to use Run for a ticket whose agent was still running. Fix: left out then.
- On the API, the lane orchestrator's list note said to ignore a restored ticket that had already run in the lane, before it reached the rule about restored tickets. Fix: the note names them as an exception.
- Not fixed here: #462, with the ticket server a run started right after a restore can count as older than it when the two clocks differ.
- Tests: `src/components/board/TrashModal.test.ts`, `src/shared/orchestrator.test.ts`

## #448 — README review finding (2026-12-31, never released)

- Merging `main` cut the last query and the closing fence from #455's entry in `docs/dbQueryList.md`, so the next heading rendered as code. Fix: both lines are back.

## #451 — Prompts for questions in the app review findings (2026-12-30, never released)

- A headless agent was told to wait up to an hour, but the app ends its run after 30 minutes and records it as failed. Fix: two waits at most, and the prompt names the limit.
- An orchestrator that a background command doesn't wake, with polling off, never looked for its answer. Fix: it waits inside its turn.
- A confirm whose reply got lost made the agent ignore its own answer on the second try. Fix: the prompt says the first try worked.
- A queued headless agent could start with the old lane's prompt if its ticket moved while undelivered answers were read. Fix: the lane is checked again after the read.
- A resumed agent wasn't told that its wait had ended. Fix: the resume prompt says to run it again.
- Vertical tab, form feed and U+0085 in an answer started a line outside the quote. Fix: they are quoted too.
- Tests: `src/shared/questionPrompt.test.ts`, `src/stores/headlessStartQueue.test.ts`

## #456 — Question stream test failed at random (2026-12-30, tests only)

- `TestQuestionWritesReachOpenStreams` (#450) asked its first question before opening the stream. The server passes notifications on asynchronously, so a slow one reached the new stream as an extra event. No event was lost. Fix: the test opens the stream first and expects that event too.

## #446 — Test audit review findings (2026-12-30, never released)

- The new main process type check skipped itself and passed when run through a symlinked path, because it compared the unresolved entry path with its own. Fix: it resolves the real path first, like the other scripts.
- The faster reset between API tests did not wait for a write still running on the server, so its rows could reach the next test, or the two could deadlock. Fix: it locks every table before deleting.
- Tests: `electron/floatingPromises.test.ts` covers the rule. The symlinked run was checked by hand, and the lock was found by reading, not by a failing test.

## #450 — Question storage review findings (2026-12-30, never released)

- On the API, listing questions right after the app's own move could still show a question as open, because the read didn't wait for the queued move and the app ignores its own change events. Fix: `listQuestions` waits for earlier writes, like the other reads.
- A question written with plain `sqlite3` and no id was accepted, and could then never be answered: SQLite allows NULL in a `TEXT PRIMARY KEY`. Fix: the id is `NOT NULL`.
- Tests: `electron/storage/apiStorage.api.test.ts`, `electron/storage/questions.test.ts`

## #442 — Start request prompt review findings (2026-12-30, never released)

- An orchestrator could report a start that never came: a ticket that had left the lane drops off the list just like an accepted one. Fix: it reports a start only once the new run shows.
- It checked the result once, after a minute, so a later refusal or an agent that died just after launch went unreported. Fix: it checks again after 5 and 15 minutes, and may ask once more for an agent that died within 3 minutes.
- It kept using the lane's Full auto from when it opened, after the user had turned it off. Fix: it reads the lane's current setting.
- Not fixed here: #457, a requested start opens no orchestrator in Ghostty, iTerm2 or Warp. #458, a Full auto ticket taken out of the start queue can be requested again.
- Tests: `src/shared/orchestrator.test.ts`, `electron/storage/startRequests.test.ts`

## #418 — Start request review findings (2026-12-30, never released)

- A request written while the app was closed could be refused because its lane "isn't in the open workflow", when the window refreshed before the board had opened on its default workflow. Fix: requests wait for the startup checks.
- A ticket that moved while other requests were being checked could still get the old lane's agent on another machine. Fix: each ticket's lane is checked again right before the launch.
- With the terminal closed, a missing orchestrator tab counted as "can't tell", so a request opened no orchestrator and the notice didn't say so. Fix: a terminal that isn't running has no tabs, and the notice says when none was opened.
- Running a waiting ticket by hand in one window could leave "The user took #N out of the start queue" on a ticket with an agent, saved by the other window. Fix: the queue tells the two apart.
- Tests: `src/stores/startRequests.test.ts`, `electron/ipcHandlers.test.ts`

## #425 — Prompt proposal review findings (2026-12-30, never released)

- "Accept all" could write a change the user had not been shown: one listed as applied, with its diff hidden, could start to fit once an earlier change was accepted. Fix: only the changes offered at the click are written.
- When saving an accepted change failed, the settings still said "Accepted" and the proposal went away. Fix: the result waits for the save. On failure the text goes back and the message says so.
- An accepted addition was offered again, and could be added twice, once another line was put between it and its unchanged line. Fix: the added lines count as applied when they follow in order.
- Dismissing two files quickly could bring the first one back. Fix: each dismissal starts from the result of the one before.
- Dismissing a file for a lane this workflow lacks also hid the proposal in the workflow that has the lane. Fix: the two dismissals have their own keys.
- Not changed: a removal with an unchanged line on one side only can't be told apart from an edited line, so it counts as applied. `feature-map.md` says to put unchanged lines on both sides.
- Tests: `src/shared/promptProposals.test.ts`, `src/components/board/PromptProposals.test.ts`, `src/components/board/LaneSettingsModal.test.ts`

## #424 — Ticket agents' query log leaves main dirty and blocks releases (2026-12-30)

- Symptom: a Release agent added its queries to the tracked `docs/dbQueryList.md` in the main checkout and left the edit uncommitted, so the pull and the release both refused to run.
- Cause: the board's rules give a relative path. The agent's worktree was removed as it started, so it moved to the main checkout and wrote there. Agents had no way to know a folder outside the repo.
- Fix: the app fills `{{notes_folder}}` in ticket agent and orchestrator prompts. The bug is only gone once the board's saved rules use it, which waits for the user's approval and for the release that has the token.
- Tests: `src/shared/notesFolder.test.ts`, `electron/ticketTracker.test.ts`

## #436 — Headless start queue review findings (2026-12-30, never released)

- In the desktop app every queued headless ticket ran its own `git fetch`, because the preload dropped the new `isFetched` argument. Fix: it is passed on, and a test compares both bridges.
- A ticket killed while its worktree was being made could still get its agent, because the kill is saved a moment after it is asked for. Fix: a kill under way is waited for before the run is sent.
- A run killed before its agent was sent offered Resume for a session that never existed. Fix: the session id is removed and the text says Run.
- In the browser build, a running agent that lost its connection was listed as "Couldn't start". Fix: a lost connection counts as a failed run and keeps its session.
- With worktrees off, the prompt of a waiting ticket named a branch nobody had made. This also affected terminal launches since #403. Fix: the queued branch goes into the prompt only with worktrees on.
- The failed starts banner showed the ticket number twice for a worktree failure ("#7: #7: could not create worktree"), found in the running app, in terminal launches too. Fix: the banner drops the number the reason already starts with.
- Tests: `src/stores/headlessStartQueue.test.ts`, `electron/preload.test.ts`

## #410 — Go to tab check review findings (2026-12-30, never released)

- Go to tab could turn inactive for an agent that was just launched, and stay so with its tab open: the run is saved before the tab opens, and nothing checked again. Fix: no check until the run has `launchedAt`, then one check.
- After a click found no tab, the button could flash active and lose its screen reader message, because ending the run changes `at`. Fix: a run is identified by `startedAt` and `sessionId`.
- Tests: `src/components/board/TicketModalGoToTab.test.ts`

## #411 — Stacked lane resize review findings (2026-12-30, never released)

- Resizing a second gap while the first resize was still being saved stored the first pair at its old heights. Cause: the second save was built from preferences that did not have the first one yet. Fix: heights not yet saved are kept and included in every save.
- Clicking the handle or holding Enter during a save made the lanes jump back to their old heights until it finished. Same fix: unsaved heights stay on screen until the last save returns.
- Tests: `src/components/board/useLaneHeightResize.test.ts`

## #435 — Agents starting limit review findings (2026-12-30, never released)

- Esc in the number field saved and closed Settings on the same key press, so a failed save was never shown. Fix: the first Esc only leaves the field.
- With Settings open in two windows, − and + counted on from the number the window had first read. Fix: the control reads the saved number again when its window gets the focus.
- Not changed: saving either setting over a `launch-settings.json` that isn't valid JSON replaces the file. Its settings already read as the defaults.
- Tests: `src/components/AgentStartLimitSetting.test.ts`

## #403 — Start queue review findings (2026-12-30, never released)

- A ticket sent back to a lane within a minute of its last launch there got no agent, and the notice said it was already waiting. Fix: only a start that has not launched yet blocks a second one.
- In the browser build, tickets stayed on "Waiting to start" for good after a server restart or 30 seconds without a connection. Fix: the page puts them back in line when it reconnects.
- ▶ Run on a waiting ticket while its lane was still launching took it out of the queue and started nothing. Fix: it keeps its place and a notice says why.
- Tests: `electron/startQueue.test.ts`, `src/stores/startQueue.test.ts`, `src/views/BoardView.test.ts`

## #392 — Ticket dependency review findings (2026-12-29, never released)

- A held ticket could lose its wait without an agent starting: when its lane was hidden by the active workflow, when it moved as the wait ended, when its two awaited tickets finished one after the other, or when Run was pressed while the lane was launching. Fix: hidden waits are left alone, checks run one at a time and look at the ticket after the write, and Run leaves the wait while the lane is busy.
- A wait extended during a check could be cleared. Fix: the conditional write compares with the numbers the check read.
- A hold lane couldn't be deleted on a board with no `in-development` lane, and deleting it from one workflow cleared it for the others. Fix: clearing a hold lane is always allowed, and it follows the same rule as other lane references.
- A held ticket's card could stay on "launching", and adding a second ticket could bring back an older hold lane pick. Both fixed.
- Known limit: on the Go API, a lost answer to the write that ends a wait leaves the ticket without an agent. The error names the ticket and says to use Run. #389 covers missed launches.
- Tests: `src/stores/ticketWaits.test.ts`, `src/shared/ticketWaits.test.ts`, `src/components/board/TicketWaitFields.test.ts`, `electron/storage/ticketWaits.test.ts`, `server/internal/postgres/schema_test.go`

## #391 — A release that can't publish left its bump and tag behind (2026-12-29)

- Symptom: `mise run release:minor` stopped with "no token" after it had bumped, committed and tagged. Local `main` diverged from origin, which blocked later releases and pulls. Seen on 0.16.0 and 0.17.0.
- Cause: the token check was the first step of `bun run release`, which runs after `npm version`. It also read only environment variables, so it missed the `gh` login the dialog uses.
- Fix: `scripts/check-release-env.mjs` runs as `preversion`, before npm changes anything. The scripts share one token lookup that ends with `gh auth token`.
- Found in review, never released: with the tag only on origin, the terminal said to resume in the dialog, and the dialog said there was no tag. Fix: the dialog fetches the tag first. #415 covers a tagged release with no ready ticket, which the dialog still blocks.
- Tests: `scripts/check-release-env.test.mjs`, `scripts/release.test.mjs`, `electron/release.test.ts`

## #397 — Variables review findings (2026-12-29, never released)

- A variable whose save failed disappeared with the text just typed. Fix: the row stays as an unsaved edit with a message.
- The Go server ran `ALTER TABLE projects` at every start, which needs table ownership and waits for open readers even when the column exists. Fix: it looks for the column first.
- Tests: `src/components/board/VariablesSettings.test.ts`, `server/internal/postgres/schema_test.go`

## #385 — Close from Open Tab review findings (2026-12-28, never released)

- × on a ticket that was resumed while the modal was open said its run was over, then ended the new agent. Fix: it refuses and says to reopen the window.
- Retrying a tab that stayed open ended whatever had been started in it since, without asking. Fix: the retry only closes the tab, and leaves it open if something is running.
- A Ghostty tab listed by name but without the title override counted as closed while its agent ran. Fix: the row stays while the tab is still listed.
- Closing the Lead's tab showed "Not running" while a headless Lead ran. Fix: the headless Lead takes its place in the list.
- A headless run without a session id failed on every retry. Fix: × says it can't be ended. #388 adds a way to end it.
- The confirmation promised Resume for runs that can't be resumed. Fix: it says which applies.
- Closing a project's last row on the Dashboard dropped keyboard focus. Fix: focus goes to the modal's Close button.
- Tests: `src/stores/closeSession.test.ts`, `electron/terminalTabClose.test.ts`, `src/components/board/OpenTabModal.test.ts`, `src/components/DashboardOpenTabModal.test.ts`

## #396 — Lane Full auto review findings (2026-12-29, never released)

- A handoff queued for a lane that was turned off and then hidden by a workflow switch still started an agent. Fix: it is parked and checks the lane once it is visible again.
- The "Full auto paused" notice was missing for a ticket whose lane was hidden. Fix: a hidden lane counts the ticket's own Full auto.
- Tests: `src/stores/agentRuns.test.ts`.

## #386 — New Project modal review findings (2026-12-29, never released)

- A failed rescan after Create cleared an unrelated notice, such as the one saying tickets were moved. Fix: only a cancelled scan's notice is taken over.
- Recreating a project whose old card was still listed hid the rescan's error, because saving the status and priority cleared it. Fix: the scan error is put back after the save.
- A scan that started while the folder was being created made Create skip its own rescan, and its save then cleared the "weren't saved" banner. Fix: Create waits for that scan, then rescans.
- Tests: `src/stores/projects.test.ts`

## #341 — App on the API review findings (2026-12-28, never released)

- A window that had not loaded yet could save its placeholder state and delete every project. Fix: `project-state:save` refuses until that page has read the state once, also after ⌘R, on both backends.
- After a save whose answer was lost, the next save sent old values over newer ones. Fix: the baseline stays at the state the renderer goes back to.
- A save made while the window was reloading undid another client's edit. Fix: it is compared with the state the window had when it sent the save.
- Quitting dropped writes still on their way. Fix: quitting waits for them, up to 10 seconds.
- A store write or clone that was saved, but whose answer was lost, had its prompt files put back or deleted. Fix: the app asks the server whether it landed.
- `pt` missed `backend.json` when only the old `Project999` database existed, and `set-version` read the setting from one folder and the database from another. Fix: both use the app's data folder.
- Tests: `electron/storage/apiStorage.api.test.ts`, `electron/ipcHandlers.test.ts`, `scripts/api-cli.test.mjs`. The wait on quit was checked in the running app only.

## #340 — Go lane and workflow API review findings (2026-12-28, never released)

- Switching to a workflow whose stored lanes had text after the list, such as `[] [...]`, read only the first value and emptied the board. Fix: the whole text must be one valid JSON list, as `JSON.parse` requires.
- Updating or restoring from a store entry whose lanes can't be read treated them as an empty list and deleted the live lanes. Fix: the Go API refuses, as switching workflows does. The app's `parseLaneRows` still does this on SQLite.
- Tests: `server/internal/api/board_test.go`, `server/internal/api/stores_test.go`

## #339 — Go ticket CLI and API review findings (2026-12-28, never released)

- `ticket update --append-description-file` with a blank file refused the whole command, so its other edits and move were lost. Fix: blank text appends nothing and the rest is saved, as `pt` does.
- `ticket list --lane` and `--watch-lane` refused a lane that is no longer on the board, though tickets still store it. Fix: a lane id that tickets still hold is accepted; an id nothing holds is still refused.
- Search missed labels, images and links sent with `\u` escapes, because they were stored as sent. Fix: text lists are stored in one encoding.
- Tests: `scripts/ticket-cli-suite.mjs`, `scripts/go-cli.test.mjs`, `server/internal/api/tickets_test.go`

## #372 — A PR saved as merged without a merge time was never acted on (2026-12-28, found in review, never released)

- Symptom: a ticket whose agent wrote `pull_request_state = 'merged'` but no merge time got no ready label and did not move. 14 tickets on this machine are saved that way, all in closed lanes.
- Cause: the merge rule needs the merge time, and the board's PR check skipped every merged ticket, so the time was never fetched.
- Fix: `checkBoardPullRequests` skips a merged ticket only once its merge time is saved.
- Tests: `src/stores/githubSync.test.ts`

## #338 — A malformed DATABASE_URL could print the Postgres password (2026-12-28, found in review, never released)

- Symptom: with an unescaped `/` in the password, such as `postgres://user:12/secret@host/db`, the server's connection error contained the rest of the password.
- Cause: the URL still parses, with `secret@host/db` as the database name, and pgx prints the database name in connection errors.
- Fix: `postgres.Open` refuses a database name containing `@` with a fixed message that says to percent-encode the password.
- Tests: `server/internal/postgres/schema_test.go`

## #338 — SQLite migration review findings (2026-12-28, never released)

- A ticket whose `project_path` was stored as a BLOB was refused as belonging to a deleted project, with advice to open the app, which deletes such rows. Fix: keys are compared as text, and the message for real orphans says the launch deletes them.
- An old attachment path outside the app's own parent folder was refused with advice that doesn't repair it. Fix: the message lists the tickets and says to correct the paths if they stay listed.
- Stopping the server with an open, unused connection exited with an error after 5 seconds. Fix: remaining connections are closed when the wait ends.
- Tests: `server/internal/migration/migration_test.go`, `server/main_test.go`

## #378 — A closed agent tab still shows as running (2026-12-28)

- Symptom: after an agent's tab closed, its ticket showed **■ Kill agent** and **Agent running · terminal** for up to 45 minutes, while **↗ Go to tab** said the tab was gone.
- Cause: a missing Ghostty or iTerm2 title proves nothing, because agents rename their tabs, so the run waited for the 45-minute stale rule.
- Fix: `agent:sessions-alive` looks for each local run's process by session id, with one `ps` read per check. A run with no process ends 3 minutes after its launch finished (`launchedAt` on the run). If `ps` can't be read, the title and 45-minute rules apply. A Go to tab miss runs the check at once.
- Limits: remote runs, runs without a session id and custom agents keep the old rules. Saved custom agents are not stored in the database, so main cannot know their session flags. Ghostty keeps a closed tab's process for a few seconds, so a Go to tab click right after closing can still find it; the next 60 s check clears it. A run without `launchedAt` (its tabs are still opening, or it started before this fix) keeps the 45-minute rule.
- Found in review, never released: a launch slower than 3 minutes could end its own agents, also from a second window, because the grace period counted from `startedAt`. A check during Kill agent could record the kill as a success; runs being killed are now skipped.
- Tests: `electron/agentSessionKill.test.ts`, `electron/ipcHandlers.test.ts`, `src/shared/agentSession.test.ts`, `src/stores/agentRuns.test.ts`, `src/components/board/focusAgentTab.test.ts`

## #362 — Shift-click could re-check a ticket Auto Run had just launched (2026-12-28, found in review, never released)

- Symptom: Command-click a card, Auto Run it, then Shift-click another: the launched ticket was checked again, and the next Auto Run would start a second agent on it.
- Cause: Auto Run unchecked the launched tickets but left the range anchor on one of them. A checked ticket overrides the already-running guard.
- Fix: `deselectTickets` in `useTicketSelection.ts` also clears the anchor when that ticket is deselected.
- Tests: `src/components/board/useTicketSelection.test.ts`

## #363 — Separate Auto Run windows (review findings, 2026-12-28)

- Warp opened two new windows on every full auto handoff once "separate" was saved: Warp can't list its tabs, so the orchestrator was opened again each time. Fix: handoffs always use the focused window.
- A Lead window that failed to open marked running tickets as failed when tickets shared the orchestrator's window. Fix: the window with the ticket tabs opens last.
- A box ticked and put back was saved as a choice for every terminal. Fix: only a real change is saved.
- Saving the choice could erase another preference still being saved. Fix: `saveSessionWindows` reads the current preferences inside the save queue. Other callers: #377.
- Tests: `src/shared/sessionWindows.test.ts`, `src/components/board/AutoRunConfirmModal.test.ts`, `src/stores/projects.test.ts`

## #361 — A path check hid outside edits, and the next save reverted them (2026-12-28)

- Symptom: an agent, `pt` or second window changed a ticket and the open window put the old value back.
- Cause: `getState()` also records that the window has seen everything. Path checks, prompt folder checks, agent lookups, project creation, first machine settings read and release called it for a small piece of the state and threw the rest away. The poll then found nothing new, and the next whole-state save wrote the window's old value.
- Second effect: on the web server, a path check from a tab opened before a restart created a baseline, so its stale save was no longer refused.
- Fix: these callers use `scanDirectories()`, `lanesOf()` or `peekState()`, which never touch the marker. `getState()` is only for handlers that return the state to the renderer.
- #348 recheck, in the real app on database copies. Old build: outside lane move, path check, then a board preference save put the lane back, at once and after a full poll. Fixed build: the move is kept both times. Quitting straight after an outside move changed nothing in either build, so the quit itself was not the cause.
- Tests: `electron/ipcHandlers.test.ts`, `electron/web/server.test.ts`.

## #356 — Standing answers could show a list that was not saved (review finding, 2026-12-28)

- Symptom: after two quick deletes the first deleted answer could come back, and the next edit would save it again. After a failed save a deleted answer stayed off screen but still reached agents.
- Cause: `StandingAnswersSettings.vue` compared each store update with its latest edit, so its own earlier save looked like an outside change. It also ignored a failed save.
- Fix: store updates are ignored while saves are pending; after the last one the list shows what is stored.
- Tests: `src/components/board/StandingAnswersSettings.test.ts`

## #365 — Cancel in the swimlane modal could lose a moved rule (2026-12-28, found in review, never released)

- Symptom: make a global rule lane-only in the Rules view, then Cancel: the rule was gone from both lists. The other way round it was in both, so agents got it twice.
- Cause: a globe move writes the global rules and the lane prompt, but Cancel restored only the lane prompt.
- Also found: cancelling one lane dropped another lane's pending Save as app default, because the cancelled flag did not name its lane.
- Fix: a globe move restarts that prompt's undo from the text after the move. The flag now holds the cancelled lane's key.
- Known limits: an edit made while Get update is running can't be undone. "Counts as closed" goes back without the tickets' original closing dates.
- Tests: `src/components/board/LaneSettingsModal.test.ts`, `src/components/PromptRulesEditor.test.ts`

## #355 — Agent prompts call a renamed lane by its old name (2026-12-28)

- Symptom: the Release lane's orchestrator was told it runs "In Dev Env", and merged tickets were to be moved to "In Dev Env". Five orchestrators were told to track "this Idea Swimlane".
- Cause: the names were typed into the saved prompts and prompt files. Only tokens are filled at launch.
- Fix: orchestrator prompts and the Idea agent prompt use the lane tokens. The In Development and Merge Request Review agent prompts use the current name plus id.
- Known limit (#368): those two still need an edit when the next lane is renamed.
- Tests: `src/shared/orchestrator.test.ts`, `evals/static/snapshots.test.ts`

## #366 — Dashboard Open Tab wrong right after launch (found in review, fixed 2026-12-28)

- Symptom: before any board had been opened, a headless orchestrator on a remote machine showed "Couldn't check" and machine names were missing. Opened before the projects had loaded, the modal said "None active" and stayed that way.
- Cause: only `BoardView` loaded the machines store on mount, so code moved to the Dashboard ran with empty machine settings. The modal copies the project list when it opens, and the button was clickable before there was one.
- Fix: the modal loads the machines before checking. The button is disabled until the projects have loaded.
- Tests: `src/components/DashboardOpenTabModal.test.ts`, `src/views/DashboardView.test.ts`

## #352 — Dev app crashes while it runs a release (2026-12-28)

- Symptom: a release started from the `bun run dev` app closed the app after the version bump, with "Unable to find Electron app … Cannot find module `out/main/electron/main.js`". The release stopped half done.
- Cause: the version bump made `tsc --watch` recompile, and `scripts/dev-electron.mjs` restarted Electron on every clean compile. Quitting stopped the release, and its build had already deleted `out/`.
- Fix: the app reports the release status to the dev script, which holds restarts until the release ends. It then restarts once, only after a success that changed the main-process output. Electron is never launched without `main.js`; the watcher is restarted to write everything again.
- Review findings, fixed: a compile triggered by the release but finishing after it failed restarted the app and erased the error; a failed build left the open app without its preload until the next save; a successful retry after a failed build restarted without need; a file deleted while being hashed stopped the dev script; `out/` wiped outside a release, then saving `main.ts`, launched `main.js` without its imports.
- Tests: `scripts/dev-electron.test.mjs`

## #351 — Adding a published workflow fails over a leftover prompt folder (2026-12-28)

- Symptom: Settings → Workflows → Published Workflows → **+** showed `Another lane here already has a different prompt in the "Idea" folder.` and added nothing.
- Cause: lanes without a custom path share `SwimlaneAgentPrompt/<lane name>/` across the project. Any different file there, even one no lane uses, refused the whole workflow (#204 rule). Ownership was decided by lane name, not by file.
- Fix: a lane whose agent or orchestrator prompt clashes gets both prompts in its own folder, and its two file paths point there. Ownership is per lane and by resolved path. Covers workflow add, Copy to board, lane add, Get update, Restore and automatic updates.
- Review finding, fixed: the new folder's name could be another lane's default folder (`Code` in workflow `Review` → `Code-Review`, the default of a lane named "Code Review" with no files yet), so both lanes shared one prompt. The name now skips any folder a lane on the board uses, also for Clone.
- Known limit (#323): a workflow whose published prompts are empty keeps the default folders, so a workflow added later can fill them.
- Tests: `electron/ipcHandlers.test.ts`

## #327 — Workflow and store rows don't highlight on hover (fixed 2026-12-27)
- `--color-hover` on the settings background had contrast 1.00–1.39, invisible in Theme+ and Gruvbox
- Fix: `--color-row-hover`, a 13% black/white wash by theme type, painted on the row's name area
- Review finding: a just-created row (accent tint) lost hover entirely; wash now layers over the tint via `background-image`

## #331 — Settings opens almost as large as the window (fixed 2026-12-27)

- Symptom: ⚙ Settings covered nearly the whole window, with no margin, when its size had been saved in a larger window.
- Cause: on open, the saved size was clamped to the full window, which skipped the 32px margin the CSS default keeps.
- Fix: the saved size is reused only when it fits the window minus 32px per axis. Otherwise the panel opens at the default 688×520 and the saved size stays in `localStorage` for a larger window.
- Tests: `src/components/UiSettingsPanel.test.ts`

## #319 — Settings stays open after leaving a screen (2026-12-26)

- Symptom: "← Projects" with Settings open showed the dashboard with Settings still open. Opening a project from the dashboard did the same on the board.
- Cause: both views read one module-level `uiDemoPanelOpen` ref, and no navigation reset it.
- Fix: `closeSettingsOnNavigation` registers one `router.afterEach` hook that closes Settings on every route change. The selected section is kept.
- Tests: `src/uiDemo.test.ts`

## #308 — Lane prompts lost when switching workflows (fixed 2026-12-26)

- Symptom: text typed in Lane Settings and not yet blurred was lost when the board switched workflow. If the other workflow was a clone, its lane was overwritten with that text, with no error.
- Cause: clones keep their source's lane ids, and a held edit was saved by lane id alone, so it landed on whichever workflow was active by then.
- Second cause: Chromium blurs a focused "+ Add rule" box while removing it, so a replaced Rules editor saved its text to the new workflow's lane.
- Fix: each held edit carries the workflow it was typed in, and `StateRepository.updateWorkflowLane` writes to that workflow whether or not it is active. A replaced Rules editor is ignored.
- Found in review: a write that main stored off the board was still drawn on a stale window's board, and the next save copied it into the clone. Main now returns `null` for such a write and the window reloads, keeping agent ticket moves that arrive with it. A saved value arriving mid-typing no longer replaces the typed text, typing that is undone is not held, and each held edit also carries its project, so browser Back cannot send it to another board.
- Covers: agent prompt, orchestrator prompt, both markdown file paths, Rules view.
- Tests: `LaneSettingsModal.test.ts`, `workflowLaneEdit.test.ts`, `stateRepository.test.ts`, `ipcHandlers.test.ts`.
- Not recoverable: text lost before the fix was never stored. A clone may hold text typed in its source; check cloned lanes by hand.

## #309 — Adding a published lane fails while agents run (2026-12-26)

- Symptom: Settings → Workflows → Swimlane Store → **+** or **Add as new lane** showed `Error invoking remote method 'lane-store:add': Error: Adding a lane is unavailable while agents are running on this board.`
- Cause: `lane-store:add` refused whenever any agent session was open under the project, idle tabs included. The renderer only tracks its own runs, so the button looked enabled. Appending a lane moves nothing, so the guard protected nothing. The store's `persist` also showed the raw IPC prefix.
- Fix: removed the guard from `lane-store:add` and from the two buttons. `persist` now strips the IPC prefix. Restore and Get update stay blocked while agents run.
- Found in review: a workflow write returns a fresh read, and an agent's lane move inside it was adopted without starting the next Full auto lane. `writeWorkflow` and `refresh` now share `adoptFreshState`.
- Tests: `electron/ipcHandlers.test.ts`, `src/components/SwimlaneStoreSection.test.ts`, `src/stores/projects.test.ts`, `src/stores/agentRuns.test.ts`

## #307 — App icon garbled at small sizes (2026-12-26)

- Symptom: Finder list view showed coloured noise instead of the stopwatch icon for the installed 0.12.0 app.
- Cause: electron-builder 26.15.2 wrote corrupt 16 px and 32 px entries when converting `assets/app-icon.png` to `.icns`.
- Fix: electron-builder 26.18.0, and `build.mac.icon` points at a committed `assets/app-icon.icns` built with `sips` and `iconutil`.
- Check: the packaged smoke test looks at the icon in Finder list view.

## #383 — Auto Run fails with "Command failed" when the fetch from origin hangs (2026-12-29)

- Symptom: moving a ticket into a lane with Auto Run on showed `Error invoking remote method 'lane:auto-run': Error: Could not fetch origin — Error: Command failed: git … fetch --quiet --prune origin`. No agent started and no reason was given.
- Cause: most likely the fetch hung and was killed at the 60-second limit, which leaves git no error text to show. The original failure was not captured. `fetchOrigin` retried only ref-lock races. The Auto Run stores also showed the raw IPC prefix.
- Fix: a fetch killed by the time limit is retried once. A second timeout says git got no answer within 60 seconds. `src/stores/agentRuns.ts` strips the IPC prefix from every error it shows or saves.
- Found in review, never released: the retry could keep a launch going past the 60-second Hermes exit limit, which counted from the start of the run. The run was then marked interrupted while its tab was about to open. Fix: `runIsOver` counts that limit from `launchedAt`.
- Tests: `electron/ticketWorktree.fetch.test.ts`, `src/stores/agentRuns.test.ts`, `src/shared/agentSession.test.ts`

## #389 — Full auto stops when a move arrives with a save, or a launch fails once (2026-12-29)

- Symptom: a ticket moved into a Full auto lane and no agent started, with no error. Or one failed fetch left it on "Agent failed" until someone started it by hand.
- Cause: a save copies the whole stored ticket back into the board, including a lane an agent just changed, and nothing compared lanes after that. The next refresh saw no difference. The reload after a failed save had the same gap. Failed launches were never tried again.
- Fix: `writeBoard` and `reloadAfterFailedWrite` compare stored lanes with the lanes this window held or wrote, and hand off outside moves. Launches that fail for a passing reason retry after 1, 5 and 15 minutes. Tickets show "Launch failed" or "No agent started" with a button.
- Tests: `src/stores/launchRetries.test.ts`, `src/shared/launchProblem.test.ts`, `electron/passingFailure.test.ts`, `src/components/TicketCard.test.ts`, `src/components/board/TicketModal.test.ts`
- Found in review, never released: a launch cleared the "launching" flag another lane had set, so a second agent could start; Retry and Start didn't re-check the ticket after the refresh; an automatic retry ran even when that refresh failed; a blocked launch replaced the ticket's last machine; the toast asked for Retry on tickets that had moved; a clone cut off by its time limit was retried and its half-finished folder accepted. All fixed, with tests in `src/stores/launchRetries.test.ts` and `electron/passingFailure.test.ts`.

## #390 — The Release orchestrator skips merged tickets that have no Release run (2026-12-29)

- Symptom: a merged ticket that reached Release without an agent started there shipped, but got no version and never moved to Done. The Release button stamped tickets from an older published version with the newest one.
- Cause: the orchestrator's ticket query needs a last run started for the Release lane, and this board's saved prompt has its own copy of it. Neither the prompt nor the button looked up which version a ticket shipped in.
- Fix: in the Release lane the query also matches tickets with a merged PR. The button stamps each ticket with the first published version that holds its merge commit. The saved prompt's new text is in `docs/prd/t390-release-lane-prompt.md`, to be applied after the merge.
- Found in review, never released: a published tag missing from the local checkout gave a ticket a later version, so the check now fetches missing ones; a ticket that shipped from a release branch stayed in the lane; an untouched old default prompt was no longer recognised as the default; merged tickets with no run were reported as needing the user because they have no tab. The new prompt text also guessed a version after a GitHub error, accepted PRs merged into another branch, and could bump past an unfinished release made on another machine.
- Tests: `src/shared/orchestrator.test.ts`, `src/shared/release.test.ts`, `electron/release.test.ts`, `src/components/board/ReleaseDialog.test.ts`

## #342 — Prompts on the API review findings (2026-12-29, never released)

- A session started on SQLite and resumed on the API was not told that the SQLite file is out of date, so its moves could be lost. Fix: the resume prompt carries the "not live" lines for local runs.
- A web tab left open while the server restarted on the other backend kept building prompts for the old one. Fix: every launch and resume asks for the ticket tracker again.
- Agents started when the configured CLI file was missing, and every ticket command they ran would have failed. Fix: the launch stops, and the notice names the file.
- Tests: `src/stores/projects.test.ts`, `src/stores/launchRetries.test.ts`, `electron/ticketTracker.test.ts`

## #434 — A plain `bun run eval` always failed (2026-12-30)

- Symptom: 8 of 9 prompt sync checks failed, and cases that must move a ticket failed because their commands were blocked. Agents were also graded on committed text that live agents don't get on its own.
- Cause: #175 made the lane markdown files extra context the app never writes, but the sync check still expected them to match the saved prompts and the evals still sent them as the prompt. The default permissions copied the Run button's, which block `sqlite3`, `git` and `gh`.
- Fix: evals send the live board's saved prompt plus the lane file, built like a real launch, and fall back to the committed file per lane. The sync check is gone. With `EVAL_EXTRA_ARGS` unset, Claude may use the tracker and the stubbed commands.
- Found in review, never released: the default allowed every `rtk` command, and `rtk proxy` can run the real `/usr/bin/osascript`; a live prompt or lane file naming the real ticket database would have reached an agent allowed to use `sqlite3`; the judge saw the prompt before its tokens and database path were filled in; a lane file path that is a folder stopped the whole run. All fixed.
- Known limit: a lane file saved outside the repo is not found from a worktree, and one outside `SwimlaneAgentPrompt/` is sent as text but is not in the sandbox repo. No lane on this board has either.
- Tests: `evals/static/lanePrompts.test.ts`, `evals/static/extraArgs.test.ts`

## #401 — A new lane's empty prompt folder leaves main dirty and blocks releases (2026-12-30)

- Symptom: creating a lane or opening its settings left two untracked empty files in the project's main checkout, so a release stopped until someone committed or deleted them.
- Cause: filling in a lane's default prompt paths also created the folder and both files. Adding a published workflow wrote both files into a separate folder even when a prompt was empty.
- Fix: only the paths are saved. A separate folder gets only the prompts with text, and names chosen in the same write are reserved so two lanes never share one.
- Tests: `electron/ipcHandlers.test.ts`

## #440 — Lane prompt change marker review finding (2026-12-30, never released)

- Closing a lane's settings with a held Enter would have opened them again: focus goes to that lane's ⚙ on close, and the next key repeat pressed it. Fix: ⚙ ignores a held key.
- Tests: `src/components/board/lanePromptMarker.test.ts`

## #402 — Questions view review findings (2026-12-30, never released)

- Closing the view with Esc or a backdrop click while typing an answer left the count and the list out of date until the next outside change: the skipped reload was only made up for by a click or key press inside the view. Fix: it is also made up for when the view closes.
- Reopen was offered for a question whose ticket was deleted, so its answer might never reach an agent. Fix: no Reopen without the ticket.
- Go to tab could go missing for an orchestrator's question when an older tab lookup finished after a newer one. Fix: the older result is ignored.
- Tests: `src/components/board/QuestionsModal.test.ts`

## #449 — Ticket trash review findings (2026-12-31, never released)

- A whole-state save built before a restore, but run after it, would have trashed the restored ticket again: the restore had already added it to the save baseline. Fix: a restore no longer changes the baseline.
- With the API, when the answer to deleting forever was lost, the attachment folders stayed on disk and a retry could not remove them. Fix: the app sends the delete again and removes the folders of every id that has no ticket.
- Tests: `electron/storage/trash.test.ts`, `electron/storage/apiStorage.api.test.ts`

## #463 — Launch queue view findings (2026-12-31, never released)

- A ticket opened with Enter needed two Escapes to close: the focused row's tooltip stayed up and took the first one. Fix: a click by keyboard hides the tooltip, like a mouse click.
- In a narrow window a long list squeezed its rows, so lane and project overlapped. Fix: rows keep their full height and the list scrolls.
- Found in review: a double-click on **Don't start**, or Enter held on it, also took out the next ticket. The row went away at once, and the next row's button got the second click or the focus. Fix: the button ignores repeated clicks and a held Enter.
- Tests: `src/components/TitleTooltip.test.ts`, `src/components/board/LaunchQueue.test.ts`; the row height was checked in the running app.

## #359 — Kill agent without a session id, review findings (2026-12-31, never released)

- Kill agent could say "killed" while something the agent started was still running: once the main process had exited, nothing else was looked for. Fix: processes are tracked by pid and start time across kills, and a run whose output is still held open reports that it can't be traced.
- An agent that exits 0 on TERM could be saved as succeeded, and move its ticket, when the kill then reported a failure. Fix: a run the app has signalled is never saved as succeeded.
- A kill from another running copy of the app (the app and `bun run web`) said "killed" and ended nothing. Fix: the run saves which app launched it, and the other copy refuses with the reason.
- Tests: `electron/agentRun.test.ts`, `electron/agentSessionKill.test.ts`, `src/stores/agentRuns.test.ts`

## #350 — Side effects next to a failed save (2026-12-31)

- A whole-state save that failed once, for example on a locked database, was not tried again. Fix: the same state is sent up to three times. The last failure is logged and shown in the error banner.
- A resized lane jumped back to its old width or height when the save failed. Fix: the size stays on screen and is saved with the next resize of the same kind. It is dropped when the board switches to another project.
- Found in review: a kept size was lost after opening the graph or launch queue, because the lanes component held it. Fix: the board view holds it.
- Found in review: with the API backend, three 30-second timeouts would hold up every later edit for 90 seconds, and a save that may have been stored was sent again. Fix: no new try starts after 15 seconds.
- Adding a scan folder that could not be saved showed no error, because the scan that follows cleared it. Fix: the error is shown again after the scan.
- Hiding a filter control, dismissing a prompt proposal and the "Updated GitHub data" notice waited for the save. Fix: they happen at once.
- Tests: `src/stores/projects.test.ts`, `src/stores/githubSync.test.ts`, `src/stores/agentRuns.test.ts`, `src/views/DashboardView.test.ts`, `src/views/BoardView.test.ts`, and the `BoardFilters`, `DisplaySettings`, `PromptProposals`, `useLaneResize` and `useLaneHeightResize` tests in `src/components/board/`

## #311 — Raw IPC error text in banners (2027-01-01)

- Symptom: error banners showed `Error invoking remote method '<channel>': Error: …` before the message, for example when the projects failed to load, a folder could not be opened, or metrics failed.
- Cause: Electron adds the prefix to every failed `ipcRenderer.invoke`, and each catch block had to remember to strip it. 12 did not.
- Fix: every bridge call goes through `invoke` in `electron/preload.cts`, which strips the prefix. `ipcErrorMessage` is now `errorMessage` and only turns a caught value into text.
- Tests: `electron/preload.test.ts`, `src/shared/errorMessage.test.ts`

## #369 — Settings editors brought back older text (2027-01-01)

- Two quick edits to the Lead orchestrator prompt or to global rules: the first save landed after the second edit, and the editor went back to the older text. Fix: changes to the stored text are ignored while a save is pending, and the stored text is shown after the last one.
- A failed save left the edited text on screen as if it was stored. Fix: the stored text is shown again. Text still being typed stays, and is saved on leaving the field.
- Typing in the Lead orchestrator's Text view was lost when an earlier save landed. Fix: typed text is kept apart from the shown text.
- Undoing an edit before its save landed was not saved, so the undone text came back. Fix: the edit is compared with the last text sent, not with the stored text.
- A global rule edit held its row number, so after the list changed elsewhere, closing the editor overwrote another rule. Fix: the typed edit is dropped when the list is replaced.
- Review findings, fixed before release: typing in a global rule vanished from the field when an earlier save landed, a graph or Lane settings refresh wiped a rule being typed, and switching boards in the Graph view during a save could write one board's global rules to another.
- Cause: each editor copied the stored value and treated its own earlier save as an outside change. All three now share `src/components/useSavedCopy.ts`.
- Tests: `src/components/useSavedCopy.test.ts`, `src/components/PromptRulesEditor.test.ts`, `src/components/TicketGraph.test.ts`, `src/components/board/LeadOrchestratorSettings.test.ts`, `src/components/board/StandingAnswersSettings.test.ts`

## #368 — Agent prompts kept the old name of a renamed lane (2027-01-01)

- The In Development and Merge Request Review prompts typed out the next lane's name, so a rename left the old one behind. Fix: the prompt files point at the Next Lane named in the lane's prompt, and two proposals in `docs/prompt-proposals/` put `{{next_lane}}` there.
- Cause behind it: a plain SQL move left the used Next Lane pick on the ticket, so the token could send a merged ticket back. On a copy of the live board, 35 of 40 picks and 56 unconditional rules named a lane the ticket had already left. Fix: a trigger in both ticket stores clears them on every lane change, and the upgrade to schema 17 clears the old ones once.
- Tests: `electron/storage/nextLaneOnMove.test.ts`, `server/internal/postgres/schema_test.go`, `src/shared/agents.test.ts`
- Review findings, fixed before release: Cancel in the ticket window lost the next lane after a lane change, and the trigger's `->>` would have made the database unreadable for `sqlite3` before 3.38.
- Tests for them: `src/components/board/TicketModal.test.ts`, `electron/storage/schemaFixture.test.ts`

## #458 — An orchestrator could restart a ticket taken out of the start queue (2027-01-01)

- Symptom: the user took a Full auto or Auto Run ticket out of the start queue, and its lane orchestrator could ask the app to start it again. Found by reading the code.
- Cause: only a start requested by an orchestrator saved a start refusal when it was taken out. For any other start the ticket had no run, no request and no refusal, so its agent looked missing.
- Fix: `forgetTakenOut` in `src/stores/startQueue.ts` saves the refusal for every queued agent start, and the orchestrator prompt says not to ask for such a ticket unless the user wants it.
- Tests: `src/stores/startQueue.test.ts`, `src/stores/headlessStartQueue.test.ts`, `src/stores/startRequests.test.ts`, `src/shared/orchestrator.test.ts`

## #470 — Button consolidation review findings (2027-01-01, never released)

- Holding Enter on Dirs opened the Scan directories window and closed it again. Cause: its × gets focus on opening and took the repeated key as a click. Fix: × and the Cancel button of every delete confirmation ignore a held key.
- Selecting a path in that window and letting go of the mouse outside it closed the window. Cause: the click lands on the backdrop. Fix: only a press that starts on the backdrop closes it, as in the ticket window. Active Sessions shares the fix. #473 covers the seven other dialogs that still do this.
- Tests: `src/components/OpenTabDialog.test.ts`, `src/views/DashboardView.test.ts`

## #457 — A requested start opened no orchestrator in Ghostty, iTerm2 or Warp (2027-01-01)

- Symptom: a requested agent start with no lane orchestrator open said "no orchestrator tab opened: couldn't check for an open one", so the agent ran with nobody watching it.
- Cause: outside Terminal a tab title that isn't listed reads as "unknown", and a requested start opens nothing on "unknown".
- Fix: when the titles don't show the orchestrator, the app looks for its process by `--name <tab title>`, and remembers orchestrator tabs it opened in the last 30 seconds. `ps` now runs with a UTF-8 locale, because without one it prints the `·` in the title as `M-BM-7`.
- Review findings, fixed before release: a shell wrapper that adds its own `--name` hid the orchestrator, a Codex prompt quoting the command counted as one, and a headless orchestrator, an agent picked in the Auto Run dialog or an invisible character in the title could lead to a second one.
- Tests: `electron/agentSessionKill.test.ts`, `electron/ipcHandlers.test.ts`, `src/stores/startRequests.test.ts`

## #377 — Overlapping board preference saves lost a change (2027-01-01)

- Symptom: of two preferences changed before the first was saved, only the second stayed. A preference saved while an orchestrator started could erase its record, so the app could no longer stop it and might start a second one.
- Cause: `saveBoardPreferences` took a whole preferences object, built from the screen before its turn in the save queue.
- Fix: it takes an update function that runs on the current preferences inside the queue, and every caller uses it. Hide in the filter bar's and a lane's right-click menu leaves something already hidden as it is, because it is built on a toggle.
- Tests: `src/stores/projects.test.ts`, `src/components/board/AutoRunDefaultsSettings.test.ts`, `src/components/board/BoardFilters.test.ts`, `src/components/board/PromptProposals.test.ts`, `src/views/BoardView.test.ts`

## #482 — Review findings on the No Workflow lane, corrected before release (2027-01-01)

- Cancel in the ticket window undid nothing when the ticket had been moved to No Workflow from outside. Cause: it sent back the old Next Lane, rules or wait, and the stores refuse the whole save for a ticket in that lane. Fix: Cancel leaves those fields out when the ticket ends up in No Workflow.
- A question asked from No Workflow read "asked in a deleted lane". Cause: the lane was added to the Active Sessions lookup but not to the one in Questions. Fix: both use `ticketLanes` in `src/shared/openSessions.ts`.
- Tests: `src/views/noWorkflowLane.test.ts`, `src/components/board/QuestionsModal.test.ts`

## #471 — Review findings on clones with lane ids of their own, corrected before release (2027-01-01)

- A GitHub pull with a clone active moved completed tickets out of the source workflow into the clone. Cause: it compared each ticket's lane only with the active workflow's closing lane, which the two no longer share. Fix: a ticket in a lane of another workflow stays there.
- A ticket in a clone stayed held after the ticket it waited for was finished in the source. Cause: finished was judged by the active workflow's lane ids. Fix: lanes are matched by the id without the clone suffix.
- Cloning changed ordinary sentences in prompts: with a lane `review`, "in this lane review the diff" got a lane id. Fix: after a bare "lane", a plain word counts only after "to", "in", "into" or "from lane", or when the phrase ends there.
- Tests: `src/shared/github.test.ts`, `src/shared/ticketWaits.test.ts`, `server/testdata/lane-ids.json`
