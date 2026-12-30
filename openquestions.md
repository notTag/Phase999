# Open Questions

Orchestrators keep their questions outside the repo, in `~/Library/Application Support/Phase999/orchestrator-notes<project path>/openquestions.md`. This file is for ticket agents.

## Ticket #351, 2026-12-28

### Open

None

### Answered

- Should adding a published workflow be refused, overwrite, or keep both when a prompt folder clashes?
	- Answer (Idea agent, from how Clone already works): keep both. The added lane gets its own folder and the existing file is never touched
- What safeguards exist when swapping between workflows?
	- Answer (Idea agent, from the code): listed in the ticket under "Safeguards today". Known gaps are #323 and #312
- Should old app-written orchestrator copies count as no clash (Idea) if existing files must stay unchanged?
	- Answer (PRD agent): no. They count as different and the lane gets its own folder, so nothing is overwritten
- Does adding a published swimlane still get refused when the active workflow already has a lane using that folder name?
	- Answer (PRD agent, from `assertPromptFolderFree`): yes, that separate rule stays
- Does it need Design?
	- Answer (PRD agent): no, there is no new or changed UI. Goes to In Development
- Who owns a prompt file when a republish renames one lane and gives another lane its old name?
	- Answer (In Development agent): the lane whose own file path it was. The other lane gets its own folder
- Merge PR #379 before v0.16.0 is published?
	- Answer: yes, a pending release should not hold up the pipeline. Until 0.16.0 is published, its local tag needs sorting out by hand before that release can continue

## Ticket #352, Idea lane, 2026-12-28

### Open

None

### Answered

- Why did the app crash during a release?
	- Answer: `bun run dev` restarted Electron when the release bumped `package.json`, while the release's build had deleted `out/`. Reproduced the recompile and the missing `main.js` in a scratch copy
- Does it affect the packaged app?
	- Answer: no. The dialog comes from `electron .`, which only the dev app uses
- Which fix?
	- Left to the PRD lane. Suggested: hold dev restarts while a release runs

## Ticket #352, PRD lane, 2026-12-28

### Open

None

### Answered

- Which fix?
	- Answer: hold dev restarts while a release runs, then restart once if main-process output changed. See `docs/prd/t352-dev-restart-during-release.md`
- Can the dev script know that a release is running?
	- Answer: yes, over a Node IPC channel. Tested with this repo's Electron
- Restart after a failed release?
	- Answer: no. The run lives only in memory, so a restart would erase the error
- Does it need design?
	- Answer: no. Dev script only, no screen changes

## Ticket #352, In Development lane, 2026-12-28

### Open

None

### Answered

- What if the last compile had errors when the release succeeds?
	- Answer: no restart, same as outside a release. The next clean compile restarts the app
- `v0.16.0` is on the local `main` only (checked 2026-12-28): publish it before this pull request merges?
	- Answer: yes, the user publishes it first. If the merge comes first, the app refuses to resume that release

## Ticket #352, Merge Request Review lane, 2026-12-28

### Open

None

### Answered

- What should happen to a wiped `out/` after a failed release?
	- Answer (review agent): compile it again straight away, without a restart, so the open app can still reload with its error on screen
- Merge PR #380 before v0.16.0 is published?
	- Answer (review agent): yes, following the later #351 decision that a pending release should not hold up the pipeline. PR #379 had already merged ahead of v0.16.0, so its tag needs sorting out by hand either way

## Ticket #355, Idea lane, 2026-12-28

### Open

None

### Answered

- Why does the orchestrator prompt still say "In Dev Env" after the lane was renamed?
	- Answer (Idea agent, from the code and the database): the app's default prompt fills in the current name, but this lane's saved prompt has the old name typed in
- Is a new token needed?
	- Answer (Idea agent): no. `{{lane_name}}`, `{{lane_id}}`, `{{next_lane}}` and `{{next_lane_id}}` already exist
- Should other boards' saved prompts change too?
	- Answer (Idea agent): not in this ticket. The syzr board has the same stale text on its Release lane

## Ticket #355, Product Requirements Document lane, 2026-12-28

### Open

None

### Answered

- Does this ticket need design?
	- Answer (PRD agent): no. It changes prompt text, a doc heading and tests, so it goes to In Development
- Are there stale lane names the Idea lane missed?
	- Answer (PRD agent, from the database): yes. Five other lanes' orchestrators say "this Idea Swimlane", and the In Development agent prompt names the Merge request lane. Both are in the PRD

## Ticket #355, In Development lane, 2026-12-28

### Open

None

### Answered

- Are tokens in the "Additional context" file text filled at launch?
	- Answer (In Development agent, from the code): yes, by `filledMarkdownContext`, for lane agents and lane orchestrators
- Does the app still read `orchestrator_prompt_override`?
	- Answer (In Development agent, from the code): only when upgrading a database older than schema 7, so its text was left alone
- Why do the In Development and Merge Request Review agent prompts name the next lane as text instead of `{{next_lane}}`?
	- Answer (In Development agent, from the code and the database): the PRD lane writes a pick to `move_to_lane_id`, and a ticket an agent moves with SQL keeps it. `{{next_lane}}` would then send a merged ticket back to In Development or Design. The prompts use the current name plus the id. Once a lane change clears the pick, they can use the tokens

## Ticket #355, Merge Request Review lane, 2026-12-28

### Open

None

### Answered

- Could `{{next_lane}}` in the Idea agent prompt follow a leftover pick (code review)?
	- Answer (review agent, from the code): only after a plain SQL move back to Idea. Moves made in the app or with `pt` clear the pick, and a pick set on purpose should win. Kept, as the PRD asks
- Do the In Development and Merge Request Review agent prompts follow a rename of the next lane?
	- Answer (review agent, tested in the app): no, the name is text, but the id stays right. #368 covers it

## Ticket #356, Idea lane, 2026-12-28

### Open

None

### Answered

- Do the existing global rules already cover standing answers?
	- Answer (Idea agent, from the code): partly. Agent and orchestrator rules are separate lists, and the Lead orchestrator gets neither
- One list or one per kind of agent?
	- Answer (Idea agent): one per board, added to ticket agent, lane orchestrator and Lead orchestrator prompts
- Should the app ship with answers already filled in?
	- Answer (Idea agent): no, the list starts empty so the app never grants permissions by itself
- Does a standing answer let an orchestrator start a release?
	- Answer (Idea agent): it can give the go-ahead, but the way to start one is #345

## Ticket #356, Product Requirements Document lane, 2026-12-28

### Open

None

### Answered

- Is a PRD required?
	- Answer (PRD agent): yes, `docs/prd/t356-standing-answers.md`
- Does the ticket need Design?
	- Answer (PRD agent): yes, the list needs a place to be edited
- Where does the section go in each prompt?
	- Answer (PRD agent): ticket agent, before the full auto text. Lane orchestrator, last. Lead orchestrator, just before the app's safety rules
- What wins when a standing answer conflicts with something else?
	- Answer (PRD agent): other rules from the app, and newer instructions from the user
- Are `{{tokens}}` in an entry filled in?
	- Answer (PRD agent): no, entries are inserted as typed

## Ticket #356, Design lane, 2026-12-28

### Open

None

### Answered

- Where is the list edited?
	- Answer (Design agent): Settings → Board Settings → Standing Answers, its own section after Lead Orchestrator, because the list reaches every agent
- Does deleting an answer ask for confirmation?
	- Answer (Design agent): no, same as deleting a rule

## Ticket #356, In Development lane, 2026-12-28

### Open

None

### Answered

- Which board gets an answer still being typed when the user switches boards?
	- Answer (In Development agent): the board it was typed on

## Ticket #356, Merge Request Review lane, 2026-12-28

### Open

None

### Answered

- What should the list show after a failed save?
	- Answer (review agent): what is stored, with the app's error message, so a deleted permission never looks gone while agents still get it
- Is the same save problem in the other settings editors fixed here?
	- Answer (review agent): no, they were not part of this ticket. Filed as #369

## Ticket #366, Idea lane, 2026-12-28

### Open

None

### Answered

- Which projects count as "visible"?
	- Answer (ticket): the ones showing under the current filter. Search and the other filters count too
- How are tabs from several projects arranged?
	- Answer (agent default): grouped by project in the Dashboard's sort order; projects with no open tabs are left out
- Can the Lead orchestrator be started from the Dashboard's modal?
	- Answer (agent default): no, the ticket only asks for a list. "Run" stays on the board

## Ticket #366, Product Requirements Document lane, 2026-12-28

### Open

None

### Answered

- What shows when a check fails, given that projects with no tabs are left out?
	- Answer (agent default): a terminal that doesn't answer gives one message for the whole modal. A silent remote machine gives a message in its own project's group, even if that group has no rows
- Do rows wait until every project has been checked?
	- Answer (agent default): no. Finished projects are listed while "Checking…" stays up for the rest
- Does an expanded card, which can shift position on the Dashboard, change the group order?
	- Answer (agent default): no, groups follow the sort order

## Ticket #366, Design lane, 2026-12-28

### Open

None

### Answered

- How are the three kinds of session told apart inside a project's group?
	- Answer (agent default): by the row's own text, with no subheadings. The Lead's row reads "Lead orchestrator"; a lane's row has "Lane orchestrator" on the right
- Where does "Checking…" go so late results don't push rows around?
	- Answer (agent default): a waiting project keeps its place in the list, with a "Checking…" line the height of a row that the result replaces
- Where does the failure message for the whole modal go?
	- Answer (agent default): between the header and the list, where it doesn't scroll away
- Where does the button go in the title bar?
	- Answer (agent default): right after "+ New project", as it follows "+ Ticket" on the board

## Ticket #366, Merge Request Review lane, 2026-12-28

### Open

None

### Answered

- What does the button do before the projects have loaded?
	- Answer (review agent): it is disabled, so the modal can't say "None active" about projects it hasn't seen

## Ticket #361, Idea lane, 2026-12-28

### Open

None

### Answered

- Where is the bottleneck?
	- Answer: path checks read the whole database to get the scan folders (33 ms against 0.01 ms). They also hide outside edits, which a later save can revert. See `docs/research/t361-codebase-audit.md`
- Is this the cause of #348?
	- Answer: not proven. The symptom matches. Recheck #348 against the fix
- Split the large files again?
	- Answer: no. It moves lines without removing any, and #341 puts an interface over the largest one
- Remove the upgrade code for older releases?
	- Answer: no. Someone updating from an older release still needs it
- Does it need design?
	- Answer: no. No screen changes

## Ticket #361, Product Requirements Document lane, 2026-12-28

### Open

None

### Answered

- Is a PRD required?
	- Answer: yes. It is a data-loss fix with several callers. See `docs/prd/t361-state-read-revert.md`
- A narrow query for each caller that throws the state away, or one shared read?
	- Answer: `scanDirectories()` for path checks, `lanesOf` for prompt folders, and one `peekState()` for the three rare callers
- Does the web server have the same problem?
	- Answer: yes, and one more: a path check after a server restart creates a baseline, so an old tab's save is no longer refused. The same fix covers it

## Ticket #361, In Development lane, 2026-12-28

### Open

None

### Answered

- Does the fix explain #348?
	- Answer: yes, as far as can be tested. A path check then a save reverts an outside lane move on the old build and not on the fixed one. Quitting alone reverts nothing. The original run cannot be replayed. Close #348 when the #361 PR merges

## Ticket #361, Merge Request Review lane, 2026-12-28

### Open

None

### Answered

- Is a new backlog ticket needed for the "old window state overwrites newer data" pattern?
	- Answer (review agent): no. This fix covers the reads and #313 covers lane writes from a stale window
- Remove the comment on `getState()`?
	- Answer (review agent): no. The PRD asks for it, and it gives the reason for the rule, which the name cannot

## Ticket #353, Idea lane, 2026-12-28

### Open

None

### Answered

- Move the unpublished tag, or show a "release pending" state?
	- Answer (Idea agent): let a resume handle it, and write the "merge anyway" rule from #351 into the prompts of the lanes that merge. No separate state needed
- Should the tag always move to the new main?
	- Answer (Idea agent, from `electron/release.ts`): no. If the installers are already built, the tag stays on the commit they were built from and newer merges wait for the next version. A tag on origin is never moved

## Ticket #353, Product Requirements Document lane, 2026-12-28

### Open

None

### Answered

- Must an incomplete draft from the old commit be removed before rebuilding?
	- Answer (PRD agent): yes. The release script reuses it, and a rebuild that stops partway could leave old and new installers in a draft that looks complete
- Merge or rebase to bring in `origin/main`?
	- Answer (PRD agent): merge. A rebase rewrites the tagged bump commit
- Does it need design?
	- Answer (PRD agent): yes, for the wording on the release confirmation screen. No new layout

## Ticket #353, Design lane, 2026-12-28

### Open

None

### Answered

- Does today's "publish or delete the tag by hand" still fit when the tag is on origin?
	- Answer (Design agent, from `electron/release.ts`): no. Deleting only the tag on origin makes it case A, so the text now says that and gives the command
- Does the dialog need a flag to tell a built release with newer merges from one without?
	- Answer (Design agent): no. One sentence is true for both

## Ticket #353, In Development lane, 2026-12-28

### Open

None

### Answered

- Does `ReleaseDialog.vue` need a change to show the new text?
	- Answer (dev agent, checked in the running app): no

## Ticket #353, Merge Request Review lane, 2026-12-28

### Open

None

### Answered

- Should a resume that moves the tag be allowed to ship no tickets?
	- Answer (review agent): no. It is now blocked with the same message as a new batch
- Fix the shared-checkout risks found in review here?
	- Answer (review agent): no. The PRD puts them out of scope, and new batches have them too. Filed as #375

## Ticket #363, Idea lane, 2026-12-28

### Open

None

### Answered

- What are the checkbox defaults?
	- Answer (Idea agent): keep Ghostty's current layout. Ticket agents separate from the orchestrator, Lead in the orchestrator's window
- Does this conflict with #274, where ticket agents and orchestrators never share a window?
	- Answer (Idea agent): this ticket is newer, so that rule becomes the default instead of fixed
- Do the checkboxes show for Headless?
	- Answer (Idea agent): no, it has no windows
- How should Terminal, iTerm2, Warp and later full auto handoffs behave?
	- Left to the PRD lane, listed in the ticket

## Ticket #363, Product Requirements Document lane, 2026-12-28

### Open

None

### Answered

- Do the defaults differ per terminal?
	- Answer (PRD agent): yes, each keeps its layout today. Ghostty splits tickets from orchestrators; Terminal, iTerm2 and Warp don't
- Can Warp open separate windows?
	- Answer: yes. A launch configuration with two windows opened both while Warp already had one open (tested 2026-12-28)
- Do later full auto handoffs follow the choice?
	- Answer (PRD agent): yes, from a choice saved per project and user. In Warp a handoff that opens only ticket tabs still uses the focused window, or each one would open another
- Can Terminal, iTerm2 and Warp add tabs to the orchestrator's window when it is already open?
	- Answer (PRD agent): not in this ticket. The modal says so in a hint
- Does closing tabs by title still work in a shared window?
	- Answer: yes, from the code. The recipes check every tab of every window
- Does it need design?
	- Answer: yes, two checkboxes and a hint in the Auto Run modal

## Ticket #363, Design lane, 2026-12-28

### Open

None

### Answered

- When does the "already open" hint show, given the dialog doesn't know if the lane orchestrator is open?
	- Answer (Design agent): in Terminal, iTerm2 and Warp whenever a visible window box is unchecked, once, under the first unchecked box
- Where does the Lead window box go?
	- Answer (Design agent): indented under "Start a Lead orchestrator", shown only while that box is ticked and usable

## Ticket #363, In Development lane, 2026-12-28

### Open

None

### Answered

- Do separate and shared windows work in each terminal?
	- Answer (tested live): yes in Ghostty, iTerm2 and Warp. Terminal opens separate windows, but any launch with two or more tabs in one window fails on this Mac with "Terminal did not open a new tab."
- Is that Terminal failure from this ticket?
	- Answer: no. The script on `main` fails the same way

## Ticket #363, Merge Request Review lane, 2026-12-28

### Open

None

### Answered

- Should a Warp full auto handoff with "separate" saved open new windows?
	- Answer (review agent): no, it uses the focused window. Warp can't list its tabs, so every handoff opens the orchestrator again and would add two windows each time
- Is a box ticked and then put back a change to save?
	- Answer (review agent): no, or it would change the layout of the other terminals
- Which window opens first?
	- Answer (review agent): the one with the ticket tabs opens last, so another window failing never marks running tickets as failed
- Is the Terminal multi-tab failure tracked?
	- Answer: yes, #376

## Ticket #354, Idea lane, 2026-12-28

### Open

None

### Answered

- Does "needs Design" need a new field on the ticket?
	- Answer (Idea agent, from the code): suggested no. Next Lane rules (#218) already pick the lane; the PRD lane's rules and prompts just disagree. PRD lane to confirm
- Where are the decision and its reason shown?
	- Answer (Idea agent): in a `## Design` section on the ticket, as #351 already did

## Ticket #354, Product Requirements Document lane, 2026-12-28

### Open

None

### Answered

- Does "needs Design" need a new field or badge?
	- Answer (PRD agent): no, confirmed. The rules pick the lane and the `## Design` section shows why
- Is a bug fix on an existing screen "changed UI"?
	- Answer (PRD agent): not if it makes the UI work as already intended. Rewording, moving, adding or removing something visible is
- What if the agent is unsure?
	- Answer (PRD agent): pick Design, and don't log a question
- Does #354 itself need Design?
	- Answer (PRD agent, by the new rule): no, only prompt text and lane settings change

## Ticket #354, In Development lane, 2026-12-28

### Open

None

### Answered

- The PRD says no unit tests are needed, but four tests failed. Why?
	- Answer (In Development agent): `evals/static/snapshots.test.ts` snapshots the assembled PRD prompt. Only the three reworded lines differ, so the snapshots were updated

## Ticket #354, Merge Request Review lane, 2026-12-28

### Open

None

### Answered

- The eval board has no Next Lane rules, so its PRD agent is told to follow rules it never sees. Fix here or later?
	- Answer (review agent): here. The eval board now has the two rules and a Design lane, and the two shortcut cases expect Design because they add visible menu text
- Is the feature map up to date, and does `docs/bugs.md` show a new pattern?
	- Answer (review agent, user allowed the check): added the PRD lane's Design decision to the feature map. No new bug pattern, so no new backlog ticket

## Ticket #365, Idea lane, 2026-12-28

### Open

None

### Answered

- What does "match the rest of our buttons" mean for Done?
	- Answer (Idea agent, from the CSS and tests): bordered secondary, like the ticket modal's header buttons. Cancel gets the same style
- Do Publish and Get update move to the footer too?
	- Answer (Idea agent): no, the ticket names only Delete and Done
- What does Cancel do in the swimlane modal, where fields save as you change them?
	- Answer (Idea agent, from the ticket modal's Cancel): undo the lane edits made since the modal opened, then close. Publish, Get update and app-wide settings are not undone

## Ticket #365, Product Requirements Document lane, 2026-12-28

### Open

None

### Answered

- Does it need a PRD?
	- Answer: yes, `docs/prd/t365-swimlane-modal-footer.md`. Cancel has to undo edits saved by several routes
- Does it need design?
	- Answer: yes, it changes two modals' buttons and layout, so it goes to Design next
- Do Resume and Kill agent in the ticket modal's footer get the border too?
	- Answer (PRD agent): yes, otherwise they look unfinished beside a bordered Done
- What about a global rule or a remote repo path typed before Cancel?
	- Answer (PRD agent): both stay saved, they reach beyond the lane

## Ticket #365, Design lane, 2026-12-28

### Open

None

### Answered

- May a prompt box sit partly behind the footer after tabbing to it?
	- Answer (Design agent, measured in headless Chrome): yes. Chrome scrolls to the text cursor, so the first line stays visible. Every other field lands fully clear
- Do Publish and Get update get a border too, now that they sit beside bordered buttons?
	- Answer (from the ticket): no, restyling them is out of scope

## Ticket #365, In Development lane, 2026-12-28

### Open

None

### Answered

- Should a failed Get update also clear what Cancel can undo?
	- Answer (from the PRD): no, only a successful one does
- Does the header still clear focused fields on very narrow windows?
	- Answer (measured in the running app): yes from 480px wide up. At 420px the header is 211px tall and can cover a field. The desktop window cannot go below 960px, so left as is

## Ticket #365, Merge Request Review lane, 2026-12-28

### Open

None

### Answered

- What does Cancel do after a rule was moved between global and lane-only (code review)?
	- Answer (review agent): the move stays, because global rules belong to every lane. Cancel takes the prompt back only to just after the move, so the rule is neither lost nor doubled
- Can an edit made while Get update is still running be undone (code review)?
	- Answer (review agent, from the code): no. The window is one local save, so it is left as a known limit
- Does Cancel bring back closing dates after "Counts as closed" was unchecked (code review)?
	- Answer (review agent, from the database trigger): no. Unchecking the box already clears them today, so it is left as a known limit

## Ticket #362, Idea lane, 2026-12-28

### Open

None

### Answered

- Which key toggles single tickets: Command or Control?
	- Answer (user): Command-click. Control-click keeps opening the ticket menu
- Can a Shift range cross lanes?
	- Answer (agent default): no. Shift-click in another lane checks just that card and makes it the new anchor
- Does a range replace the existing selection?
	- Answer (agent default): no, it adds to it

## Ticket #362, PRD lane, 2026-12-28

### Open

None

### Answered

- Does Shift-click move the anchor?
	- Answer (PRD agent): no, only when there was no usable anchor. A second Shift-click measures from the same card, as on macOS
- What does Command-Shift-click do?
	- Answer (PRD agent): the same as Shift-click

## Ticket #362, Design lane, 2026-12-28

### Open

None

### Answered

- Do checked cards need a stronger look than the checkbox?
	- Answer (Design agent): yes, a 4px accent bar on the left edge. The border stays for hover and focus, and a tinted fill would cost title contrast
- Are the shortcuts hinted anywhere?
	- Answer (Design agent): only in the checkbox tooltip
- How is text highlight stopped?
	- Answer (Design agent, tested in headless Chrome): `user-select: none` on the card, so no mousedown handling

## Ticket #362, In Development lane, 2026-12-28

### Open

None

### Answered

- Does Control-click only open the ticket menu?
	- Answer (In Development agent, tested in the app): yes. The ticket stays closed and the selection is unchanged
- Do dragging and Find on page still work with `user-select: none` on cards?
	- Answer (In Development agent, tested in the app): yes, single and bulk drag both move tickets, and Find still matches card text

## Ticket #362, Merge Request Review lane, 2026-12-28

### Open

None

### Answered

- Should a Shift-click still measure from a ticket Auto Run just launched (code review)?
	- Answer (review agent): no. It would check the running ticket again and the next Auto Run would start a second agent, so launching the anchor ticket clears the anchor

## Ticket #342, Idea lane, 2026-12-28

## Ticket #379, Idea lane, 2026-12-28

### Open

None

### Answered

- Should the "SQLite file is not live" line appear only when a prompt contains `sqlite3`?
	- Answer (Idea agent): no, on every local prompt in API mode. A text check misses the bare `SELECT` in `Merge-Request/AgentPrompt.md`, linked files, and any `CLAUDE.md`
- How can one `SwimlaneAgentPrompt/` file serve both backends?
	- Answer (Idea agent): the orchestrator files use the existing `{{ticket_state}}` token, and the Merge Request agent file describes the read in words
- What does `{{database_path}}` fill in on the API?
	- Answer (Idea agent): a "not live, use the CLI" placeholder, as it does for a remote orchestrator
- Do 20 lanes still store `sqlite3` in their orchestrator prompt?
	- Answer (Idea agent, checked in the live database): yes, 5 each on electron-app, Space-Tag-App, P999-Web and syzr

## Ticket #342, Product Requirements Document lane, 2026-12-28

- Which headers get the Support button?
	- Answer (Idea agent, from the title): the projects dashboard and the ticket board
- Which Stripe account?
	- Answer (Idea agent, from the ticket's example): East End Systems, which the Stripe CLI is logged in to
- What is the live product called?
	- Answer (agent default): "Support Phase999"
- When are the live product, price and payment link created?
	- Answer (Idea agent): in the In Development lane. The ticket already approves creating them live

## Ticket #379, Product Requirements Document lane, 2026-12-28

### Open

None

### Answered

- What happens in API mode if the app can't tell which backend it is on?
	- Answer (PRD agent): it doesn't start the agent. Today's fallback is the default SQLite path, which would be the stale file
- Can development start now?
	- Answer (Lead orchestrator): no, not until #341 is merged. Order: #338, #339, #340, #341, #342
- Are the test-app and scale-test scripts moved to the API here?
	- Answer (PRD agent): no. They keep copying the SQLite file, and the README says it is stale in API mode

## Ticket #342, In Development lane, 2026-12-29

### Open

- Two behavioral eval cases fail the same way on SQLite and on the API, because the case no longer matches the lane prompt. Change the cases here, or in their own ticket?
	- `in-dev/basic` expects `mise run release:*` and a move to `in-production`, but the lane prompt is now "Wait for a message from the agent orchestrator for instructions."
	- `prd/clear` always demands a full PRD, but the lane prompt lets the agent skip one. It passed 1 of 3 runs on each backend

### Answered

- What should prompts name when the server isn't on the CLI's default port, or the app runs with another data folder?
	- Answer (In Development agent): a launcher the app writes, `<userData>/ticket-cli`, that sets both. The plain CLI would talk to another server, possibly the real board
- What happens when the configured `url` is one the CLI can't reach (`https` or `[::1]`)?
	- Answer (In Development agent): no agent starts and the notice says why, because every tracker command would fail or reach another server
- The API's `watchLane` filter misses merged tickets that never ran in the Release lane. Change the server?
	- Answer (In Development agent): no, the server is out of scope. That lane's prompt gets a second command that lists the whole lane
- `--numbers 0` is refused by the CLI, but orchestrator prompts say to use 0 when no ticket is followed
	- Answer (In Development agent): the prompt says to leave out `--numbers` then

## Ticket #342, Design lane, 2026-12-28

### Open

None

### Answered

- Who moves #342 to In Development once #341 is merged? The design is done, and the ticket is held in Design until then
	- Answer (2026-12-29): #341 was merged as PR #400 and the ticket was then moved to In Development

- Where do the "not live" lines go in a prompt?
	- Answer (Design agent): right after the project lines for orchestrators and right after the ticket details for ticket agents
- Could an orchestrator read "use the CLI" as permission to write?
	- Answer (Design agent): the last "not live" line says rules about the ticket database, such as read-only, apply to the CLI too
- Is the `{{database_path}}` placeholder safe inside an old `sqlite3` command?
	- Answer (Design agent, run in bash and zsh): yes, the shell reads `<ticket` as a missing file and the command fails without creating anything

- Link element or button?
	- Answer (PRD agent): a button that calls `window.open`. All header styles target `button`, and the main process already sends web URLs to the browser
- Where does the button sit, and what happens in a narrow window?
	- Answer (PRD agent): last in the group that collapses into the `⋯` menu, in both headers. Design can change the position
- What happens offline?
	- Answer (PRD agent): the button stays enabled and the browser shows its own error

## Ticket #379, Design lane, 2026-12-28

### Open

None

### Answered

- Where does the button sit?
	- Answer (Design agent): last in the group that collapses, in both headers, as the PRD suggested
- Does it need its own colour or style?
	- Answer (Design agent): no. It's a plain secondary button with a full-colour cup, and needs no new CSS
- Is it OK that both headers now collapse into `⋯` at the default 1280px window?
	- Answer (Design agent default): yes, the ticket asks for the button in both headers. The alternative is to keep Support permanently in `⋯` on the board

## Ticket #379, In Development lane, 2026-12-28

### Open

None

### Answered

- Does the Stripe CLI have live write access?
	- Answer (In Development agent): yes. The product, price and payment link were created live in East End Systems
- Does the live link enforce the amounts?
	- Answer (In Development agent, checked on the page): yes. It suggests $20.00 and rejects $4.99 with "The minimum amount is $5.00."

## Ticket #379, Merge Request Review lane, 2026-12-28

### Open

None

### Answered

- Does the button open the link from both headers in the running app?
	- Answer (review agent): yes, at 1600px, 1280px and 960px, by click, Enter and Space. The call that opens the browser was replaced with a recorder, so no browser tab opened

## Ticket #378, Idea lane, 2026-12-28

### Open

None

### Answered

- Is this a real bug?
	- Answer (Idea agent, from #367's saved run and the code): yes. Once a Ghostty tab is closed, its run stays marked running until it is 45 minutes old
- Can a missing tab title simply count as "agent gone"?
	- Answer (Idea agent): no. Agents can rename Ghostty and iTerm2 tabs, so a live agent would be marked ended. Check for the agent's process by session id instead
- How long should a new run wait before a missing process counts as ended?
	- Answer (Idea agent, suggested default for the PRD): 3 minutes. One process in today's 10-ticket Auto Run started 51 s after its run was recorded

## Ticket #378, Product Requirements Document lane, 2026-12-28

### Open

None

### Answered

- Is a PRD required?
	- Answer (PRD agent): yes. The fix changes how every terminal run is judged finished. See `docs/prd/t378-closed-tab-still-running.md`
- Which wins when the tab title and the process disagree?
	- Answer (PRD agent): the process. Titles can be renamed, and a tab can stay open after its agent quits
- Can the check reuse Kill agent's session matching as is?
	- Answer (PRD agent, from the code): not fully. Kill agent matches built-in agents only, so a live custom agent would look ended. Match saved agents too

## Ticket #378, In Development lane, 2026-12-28

### Open

None

### Answered

- How does the check match custom agents (PRD R2)?
	- Answer (In Development agent, from the code): it skips them, so they keep the 45-minute rule and a live one is never marked ended. `agents` in the app state is never saved to the database, so main has no saved agents to match

## Ticket #378, Merge Request Review lane, 2026-12-28

### Open

None

### Answered

- When does the 3-minute grace period start (code review)?
	- Answer (review agent): when the launch finishes, saved on the run as `launchedAt`. Counting from `startedAt` could end agents whose lane took over 3 minutes to open its tabs
- Can a saved agent with a built-in id and other session flags be marked ended (code review)?
	- Answer (review agent, from the code): not today. Nothing in the app writes `state.agents`

## Ticket #370, Idea lane, 2026-12-28

### Open

None

### Answered

- Where should orchestrators keep open questions so the main checkout stays clean?
	- Answer (Idea agent; the ticket left the choice to this lane): one file per project in the app data folder. Ticket agents keep using `openquestions.md` in their worktree
- Why not the database, or a commit and push per edit?
	- Answer (Idea agent): the database needs a new table and a screen. Pushing each edit skips review and races other orchestrators and merges
- Does `docs/dbQueryList.md` have the same problem?
	- Answer (Idea agent): yes, for any orchestrator that logs queries there, so the same rule covers it

## Ticket #370, Product Requirements Document lane, 2026-12-28

### Open

None

### Answered

- Which rule tells orchestrators to write `openquestions.md`?
	- Answer (PRD agent, from the database): the last line of this board's saved Lead prompt. Lane orchestrators have no such rule
- Does app code have to change?
	- Answer (PRD agent, from `src/shared/orchestrator.ts`): no. The saved Lead prompt, the global orchestrator rules and the Release lane prompt change
- What is the new file called?
	- Answer (PRD agent): `openquestions.md` in `~/Library/Application Support/Phase999/orchestrator-notes<project path>/`. The full path as folders keeps projects apart
- Does it need Design?
	- Answer (PRD agent): no, no app UI changes. Goes to In Development

## Ticket #370, In Development lane, 2026-12-28

### Open

None

### Answered

- Did the app's prompt builder change the new path in any prompt?
	- Answer (In Development agent, from the built prompts): no. The Lead, lane and Release prompts all name the full path

## Ticket #370, Merge Request Review lane, 2026-12-28

### Open

None

### Answered

- Can two orchestrators overwrite each other in the shared notes file (code review)?
	- Answer (review agent): yes, if both save at the same moment, and there is no git history to recover from. Kept as the PRD has it: the rule says to read again right before each edit and change only your own entries. If an entry is ever lost, give each orchestrator its own file
- Does anything from the old "Lead orchestrator" section still need copying?
	- Answer (Lead, via the review orchestrator, and a line-by-line compare): no. Only the two open entries differ, and the new file has newer wording for both

## Ticket #338, Idea lane, 2026-12-28

### Open

None

### Answered

- Would the live database migrate, given that #302 has "project999" in an attachment path?
	- Answer (Idea agent, checked on a snapshot): yes. Only the file name matches, so the check looks for the old attachments folder instead
- What happens to a source column Postgres doesn't have, such as the leftover `swim_lanes.auto_run_json`?
	- Answer (Idea agent): skipped and reported when empty, refused when it holds data. It is empty in the live file
- Which route tests the token, with no ticket endpoints yet?
	- Answer (Idea agent): `GET /v1/health`

## Ticket #338, Product Requirements Document lane, 2026-12-28

### Open

None

### Answered

- Does the ticket need Design?
	- Answer (PRD agent): no. Server, schema and a command-line tool; the app's UI doesn't change
- Does a read-only `VACUUM INTO` through `modernc.org/sqlite` leave a WAL source untouched?
	- Answer (PRD agent, tested on a small database): the database file and existing `-wal` stay byte-identical and uncheckpointed rows are copied. `-shm` changes, and an empty `-wal` and a `-shm` can be left beside a source that had none
- Does opening the file in the app repair every foreign key violation?
	- Answer (PRD agent, from `removeRowsOfDeletedProjects`): no, only rows of deleted projects. The migration lists the others instead
- What does `/v1/health` return when Postgres is down?
	- Answer (PRD agent): 503 with code `database_unavailable`
- How do the Postgres and SQLite schemas stay in step until SQLite is dropped?
	- Answer (PRD agent): a SQL file generated from `schema.ts`, checked by `bun run test`, and a Go test that compares Postgres with it

## Ticket #338, In Development lane, 2026-12-28

### Open

None

### Answered

- What does the migration do with a source that lacks a table or column Postgres has, or has no `local` user?
	- Answer (In Development agent): refuses it with "open the file in the current app once". A launch adds all three
- What about a table Postgres doesn't have?
	- Answer (In Development agent): same rule as an unknown column. Data in it is refused; an empty one is skipped and reported
- When is an unknown column empty?
	- Answer (In Development agent): when every row is NULL or an empty string
- Which Postgres version and development port?
	- Answer (In Development agent): 17, on 55432

## Ticket #338, Merge Request Review lane, 2026-12-28

### Open

None

### Answered

- Does a copy of the live database migrate in full?
	- Answer (review agent, tested): yes. All 15 table counts match, and ticket and lane visit checksums are the same in both databases
- Can the `DATABASE_URL` password reach an error message?
	- Answer (review agent, tested): it could when the password held an unescaped `/`. Such URLs are now refused with a fixed message

## Ticket #372, Idea lane, 2026-12-28

### Open

None

### Answered

- Move the ticket after an outside merge, or only flag it?
	- Answer (Idea agent, from the code): both, by the existing rule. Full auto tickets move to their Next Lane, the others get the `ready → <Next Lane>` label
- Do `move_rules` and `move_on_complete` already cover this?
	- Answer (Idea agent, from the code): no. `move_on_complete` is a leftover column and `move_rules` is only stored and loaded

## Ticket #372, Product Requirements Document lane, 2026-12-28

### Open

None

### Answered

- How often should open PRs be re-checked while a board is open?
	- Answer (PRD agent): every 5 minutes after the last pass finishes, also when the window is in the background
- Does a failed, blocked or interrupted run stop the merge from counting?
	- Answer (PRD agent): no. Only a run still marked running holds it back
- Does the merge count with unticked checklist items?
	- Answer (PRD agent, from the code): yes, as a completed run does today
- Does the ticket need Design?
	- Answer (PRD agent): yes. The ready label shows in a new situation and its tooltip text changes

## Ticket #372, Design lane, 2026-12-28

### Open

None

### Answered

- Does a merge need its own tooltip words, or does one sentence cover every cause?
	- Answer (Design agent): one sentence, "Finished in this lane. Ready to move to <lane>". The label doesn't store why the ticket is ready, and the PR dot already shows the merge
- Does other text become wrong after a merge?
	- Answer (Design agent, from the code): yes, the Full auto hint in the ticket modal and the Full auto tooltip in lane settings. Both name only the checklist, so both change

## Ticket #372, In Development lane, 2026-12-28

### Open

None

### Answered

- Should a write to one board also act on merged tickets on other boards, as the PRD says?
	- Answer (dev agent, from the code): no. A board write saves only its own board, so another board's ticket would move on screen and start an agent without being saved. Each board is checked on its own writes and on every outside refresh
- Unticking a checklist item clears the ready label. Should it after a merge?
	- Answer (dev agent): no. The merge still counts, and clearing it would let a Full auto ticket move on the next write
- What does the notice say when killing an agent moves a merged ticket?
	- Answer (dev agent): both, "Agent on #N killed. Moved #N to <lane>."

## Ticket #372, Merge Request Review lane, 2026-12-28

### Open

None

### Answered

- Should the review's remaining findings hold up the merge?
	- Answer (review agent): no. Resuming an agent as its merge is noticed, and a merge counted for the wrong lane, are short windows and went to #384
- Setting a Next Lane moves merged Full auto tickets that were waiting in that lane. Is that right?
	- Answer (review agent, from the PRD): yes. The rule checks the current state, and a missing Next Lane was the only thing holding them
- Is a full PR check on every board switch too much?
	- Answer (review agent, from the PRD): no. The board check on open stays, and the busiest board makes 17 lookups against 5000 an hour

## Ticket #339, Idea lane, 2026-12-28

### Open

None

### Answered

- Does `bun run pt` switch to the API in this slice?
	- Answer (Idea agent, from the PRD): no. The app stays on SQLite until #341, so agents' writes to Postgres would never reach the board. This slice ships the Go CLI with the same commands, and #341's setting switches `bun run pt` to it
- Do `pt`'s current options cover every agent query in the audit?
	- Answer (Idea agent): no. Search, lane fields, title, checklist, version, a PR write with a move, and a guarded next-lane write are missing. The ticket lists what to add
- Does this cover #14, #20 and #52?
	- Answer (Idea agent): #14 yes, once #342 is done. #20 all but the environment variables that name an agent's ticket. #52 all but saving a run's result when its window closes. Close none of them now

## Ticket #339, Product Requirements Document lane, 2026-12-28

### Open

None

### Answered

- Can development start before #338 is merged?
	- Answer (Lead orchestrator): no. The order is #338, #339, #340, #341, #342. The PRD and the ticket both say so
- Should `PATCH /v1/tickets/{id}` accept a lane change?
	- Answer (PRD agent, from `StateRepository.updateTicket`): yes, as a plain field with no move rules, because #341 needs the app's current behavior. The CLI always uses the move endpoint
- Does `--from` guard only next-lane writes?
	- Answer (PRD agent, from audit row A15): no, it guards any `ticket update`
- How do the `pt` test cases run against the Go CLI without making `bun run test` need Docker?
	- Answer (PRD agent): a separate script, run in the Go CI job

## Ticket #339, In Development lane, 2026-12-28

### Open

None

### Answered

- `pt`'s tests expect `--title`, and `--from` without `--to`, to be refused. The Go CLI has to accept both. Which cases are shared?
	- Answer (In Development agent): all but those two and the SQLite file checks, which stay in `scripts/pt.test.mjs`
- Does a new ticket get an `updatedAt`? The app leaves it empty
	- Answer (In Development agent): yes, the creation time, since the PRD stamps it unless the caller sends it. Lists sort a ticket without one by `createdAt`
- Can a caller send its own `id` and `createdAt` when it creates a ticket?
	- Answer (In Development agent): yes, because the app picks both today and #341 needs that. An id already in use gets 409
- Which `updatedAt` wins when a move's edit sends one?
	- Answer (In Development agent): the caller's, by the PRD's general rule. The CLI never sends one
- What if the stored checklist is malformed and someone adds or ticks an item?
	- Answer (In Development agent): refused, so the stored text isn't lost. Replacing the whole checklist works
- Does a search for `"` or `\` match the JSON around labels and links?
	- Answer (In Development agent): no. Those columns are searched with the text escaped the way JSON stores it

## Ticket #339, Merge Request Review lane, 2026-12-28

### Open

None

### Answered

- What does `ticket list --lane` do with a lane that is no longer on the board?
	- Answer (review agent): it lists the tickets that still store that lane id. An id no ticket holds is refused as unknown, so a typo doesn't look like an empty lane
- What does appending a blank file do?
	- Answer (review agent): nothing is appended, and the command's other edits are saved


## Ticket #340, Idea lane, 2026-12-28

### Open

None

### Answered

- Can store add, update and restore be one request each?
	- Answer (Idea agent, from the code): no. The files written can differ from the text the server returned (an app-written copy is kept, or a clashing lane gets its own folder), so the ticket proposes two calls: get the text, then save what was read back
- Will Go produce the same store fingerprints as the app?
	- Answer (Idea agent, tested on Go 1.27.1): not by default. Go escapes `<`, `>`, `&`, U+2028 and U+2029 in JSON, and JavaScript does not. The ticket asks for a comparison test first
- Can #340 go to PRD before #338 and #339 are built?
	- Answer (Idea agent): yes. The PRD only needs the audit. Development waits for both to merge
- Does the release fix in E14 replace #344?
	- Answer (Idea agent): no. #344 fixes the SQLite code, and should land before #341 runs the same tests on both backends

## Ticket #340, Product Requirements Document lane, 2026-12-28

### Open

None

### Answered

- Does the ticket need Design?
	- Answer (PRD agent): no. It is server only
- Will fingerprints still match after #338's migration drops `swim_lanes.auto_run_json`?
	- Answer (PRD agent, tested on a copy of the live database): not by themselves. 2 of 6 linked workflows match with the column and none without it, so the PRD has Go accept both forms
- How does the server know that the store entry or board changed between the two calls?
	- Answer (PRD agent): the first call returns a hash of everything the save depends on, and the second sends it back. `updated_at` alone would miss a change on the board
- Which endpoints skip the workflow lock check?
	- Answer (PRD agent, from the code): the audit's table left out E14, E20, E29, E30, E37 and E39. Added
- When can development start?
	- Answer (Lead orchestrator, passed on by the PRD orchestrator): after #339 is merged

## Ticket #340, In Development lane, 2026-12-28

### Open

None

### Answered

- One PR or two?
	- Answer (dev agent): two, as the PRD allows. E10-E26, E43, E44 and the fingerprints come first, then the stores (E27-E42)
- Does E15 return what the app loads today?
	- Answer (dev agent, tested): yes. On a migrated copy of the live database it matched `peekState` in every field, in about 220 ms
- Older stored lanes can hold a filled `default_agent_orchestrator_prompt`. Does Go need the app's old template to decide whether to keep it?
	- Answer (dev agent, checked in the live database): no. It is blank everywhere. If one is ever filled and the lane has no current prompt, Go copies it across
- What happens to a board's ticket when E16 deletes it on one board and saves it on another?
	- Answer (dev agent): the save wins. E16 saves tickets on every board first, then deletes only from the board named in the request
- Does E16 set `updatedAt`?
	- Answer (dev agent): no, as today. The app sends it as a changed field
- What does a write that changes nothing send on the stream?
	- Answer (dev agent): nothing
- What if a stored workflow's lanes can't be read?
	- Answer (dev agent): as today. Lists show it with no lanes, and switching to it is refused
- What if a store entry's lanes can't be read?
	- Answer (review agent): adding, updating or restoring from it is refused with 409. The app treats them as an empty list, which deletes the live lanes
- Do Go and the app agree on which linked workflows have local edits?
	- Answer (dev agent, tested): yes, on all 6 linked workflows in a copy of the live database (2 unedited, 4 edited). Both were given the prompts saved in the store, not the prompt files on disk. No live lane is linked to the lane store, so lanes are covered only by the tests
- What does a store save return?
	- Answer (dev agent): E31 and E32 return the lane, and E39-E41 the workflow summary. The first call returns `revision`, `workflowName`, `lanes`, `prompts` and `replacedLanes`
- Does a store save fail if another workflow on the board changes in between?
	- Answer (dev agent): no. The revision covers the board's lanes, the target workflow, which one is active, and the store entry with its versions

## Ticket #383 — Auto Run fails with "Could not fetch origin — Command failed" (Idea, 2026-12-28)

### Open

None.

### Answered

- Is the error specific to the Product Requirements Document lane?
	- Answer (idea agent, checked in the code): no. Every local Auto Run that uses worktrees fetches origin first
- Why does the message give no reason?
	- Answer (idea agent, tested): git printed nothing. A fetch killed by a time limit gives the same form of message, so the 60-second limit is the likely cause. The original failure wasn't captured
- Should Auto Run start from an old `origin/main` when the fetch fails?
	- Answer (user, in #277): no, keep failing
- How many retries after a timeout?
	- Answer (idea agent, default): one, since each try can take 60 seconds

## Ticket #383 — Auto Run fails when the fetch from origin times out (PRD, 2026-12-29)

### Open

None.

### Answered

- Do SSH machines come through the same path?
	- Answer (PRD agent, checked in the code): yes. They use the same `fetchOrigin` and the same 60-second limit, so the fix covers them
- How do we recognise a timeout?
	- Answer (PRD agent, tested): the error has `killed: true` and `signal: 'SIGTERM'`. An empty stderr isn't a safe test, because a warning printed before the hang is kept
- Do timeout retries and ref-lock retries share one limit?
	- Answer (PRD agent, default): no. One retry for timeouts, two for ref-lock races, counted separately
- Is a wait of about 2 minutes before the error acceptable?
	- Answer (PRD agent, default): yes. It keeps the 60-second limit and the single retry
- Does it need Design?
	- Answer (PRD agent, Next Lane rules): yes. The text of the error toast changes

## Ticket #383 — Auto Run fails when the fetch from origin times out (Design, 2026-12-29)

### Open

None.

### Answered

- What should the toast say after two timeouts?
	- Answer (Design agent): the PRD's proposed wording, unchanged
- Should the `Error invoking remote method 'lane:auto-run': Error:` prefix go?
	- Answer (Design agent, default): yes, with the existing `ipcErrorMessage`. The PRD left this to Design

## Ticket #341, Idea lane, 2026-12-28

### Open

None

### Answered

- What if the config file is broken or names an unknown backend?
	- Answer (Idea agent): launch stops with the error dialog. Falling back to SQLite would split the data, the same as with an unreachable server
- Should a timed-out write be sent again?
	- Answer (Idea agent): no. It may have been committed, so report the failure and reload
- Can agents use a board in API mode before #342?
	- Answer (Idea agent): not for real work. Their prompts still name the SQLite file, so the README says so
- Do all storage tests run against both backends?
	- Answer (Idea agent): the behavior tests do. Migration, backfill and snapshot tests are about the SQLite file and stay SQLite-only

## Ticket #341, Product Requirements Document lane, 2026-12-28

### Open

None

### Answered

- When can development start?
	- Answer (Lead orchestrator): only after #340 is merged. Order: #338, #339, #340, #341, #342
- Does `bun run pt` follow the backend setting?
	- Answer (PRD agent): yes. #339 leaves it on SQLite and expects this ticket to switch it, so API mode runs the Go CLI. `set-ticket-version` does the same
- Does Show Backups in Finder stay on in API mode?
	- Answer (PRD agent): no. Its snapshots are of the stale SQLite file, so it is disabled along with Back Up Database Now
- How does a window reload after a failed write, a reconnect or an outside change?
	- Answer (PRD agent): all three set the same "changed" mark, and the existing poll retries until the state is read

## Ticket #341, Design lane, 2026-12-28

### Open

None

### Answered

- Does the startup dialog suggest deleting `backend.json` to get back in?
	- Answer (Design agent): no. That opens the stale SQLite file and splits the data. The README covers going back
- How do the disabled backup items explain themselves?
	- Answer (Design agent): a visible second line under each (`sublabel`, macOS 14.4 or later), because DESIGN.md UX-09 rules out relying on hover
- May an error quote the bad value from the config?
	- Answer (Design agent): no. Someone could have pasted the token there, so the text names only the field

## Ticket #341, In Development lane, 2026-12-28

### Open

None

### Answered

- How is a forgotten `await` on a path check caught?
	- Answer (Development agent): twice. The checked path is a promise, so using it unawaited fails typecheck, and `electron/floatingPromises.test.ts` fails on any promise nothing waits for. A third test calls every handler that checks a path with one outside the scan directories, on both backends
- Do path checks need a cached copy of the scan directories?
	- Answer (Development agent): no. The request takes about 3 ms on a local server
- What does a window do after a save whose answer never came?
	- Answer (Development agent): it reports the failure, then reloads and shows what the server has
	- Changed in review: the baseline no longer takes the sent state. The renderer goes back to its old state after a failed save, so the next save would have sent the old values over newer ones
- Can `bun run pt` use a server on another machine?
	- Answer (Development agent): no. The Go CLI only connects to `127.0.0.1`, so with another address in `url` both scripts stop and say so. The app itself can use an `https` address
- Does the server check that image paths are inside the attachments folder (from #339's review)?
	- Answer (Development agent): still no, and #341 doesn't need it to. The app opens and serves only files inside its attachments folder, on both backends. Another caller with the token can still store any path
- Does the server check link schemes (from #339's review)?
	- Answer (Development agent): still no. The desktop app only opens `http` and `https` links. `TicketModal.vue` shows `externalUrl` as a link without checking it, which matters in the web app and is the same on SQLite. Needs its own ticket
- Do the two backends differ anywhere?
	- Answer (Development agent): in four small ways. The API refuses a new ticket in a lane the board doesn't have, refuses a blank ticket title, refuses a store update for a workflow whose saved lanes can't be read (SQLite treats them as empty), and keeps a retired default prompt that SQLite drops. The app never sends the first. Clearing a title in the ticket window saves on SQLite, but on the API it shows an error and the old title comes back

## Ticket #341, Merge Request Review lane, 2026-12-28

### Open

None

### Answered

- Do the unchecked image paths and link schemes from #339's review belong in this PR?
	- Answer (Merge Request Review agent): no. This PR changes neither, and both behave the same on SQLite. Image paths are contained by the app: it opens and serves only files inside its attachments folder. The unchecked `externalUrl` link in `TicketModal.vue` needs its own ticket, and this one may not change `src/`
- Does SQLite delete live lanes when a workflow store entry's lanes can't be read (from #340's review)?
	- Answer (Merge Request Review agent): from the code, yes. `applyWorkflowStoreEntry` reads them through `parseLaneRows`, which returns an empty list, and `replaceLiveLanes` then writes that list. It predates this PR and needs its own ticket
- What if the server is still unreachable when the app asks whether a store write landed?
	- Answer (Merge Request Review agent): the old files go back, as the ticket asks for any failure. The error is shown, and the update can be taken again with force
- Which small gaps stay after review?
	- Answer (Merge Request Review agent): three. Quitting waits only for writes that reached the main process, not for edits still queued in the page. It also doesn't wait for a release's ticket moves. And if a store write is lost while another client edits the same board, the new prompt files stay although the update wasn't saved

## Ticket #371, Idea lane, 2026-12-28

### Open

None

### Answered

- May agents use grep in shell commands, or does the ban stay?
	- Answer (user): the ban stays. grep and rg are blocked because fff is faster than both, so agents use fff
- Would project allow rules have prevented the denials on #354 and #362?
	- Answer (Idea agent, from the transcripts): no. Both commands contained a grep, which the RTK hook turns into the denied `rtk grep`, and a deny rule wins over an allow rule
- Should the app check lane prompt commands when Auto Run starts?
	- Answer (Idea agent): no. It would not have caught these cases, and the app cannot predict the commands an agent writes
- Does RTK's `exclude_commands` also cover a grep after a pipe?
	- Answer (Idea agent, dry run of `rtk hook claude` 0.48.0 with a throwaway config): yes, and after `&&` and `;` too. Other commands in the same line are still rewritten

## Ticket #371, Product Requirements Document lane, 2026-12-28

### Open

None

### Answered

- Do orchestrators need the no-grep rule too?
	- Answer (PRD agent, from the code and transcripts): yes. They have their own rules list, so the agent rule never reaches them, and an orchestrator command with a search word was denied too
- Is fixing the repo's `CLAUDE.md` enough?
	- Answer (PRD agent): no. Agents also load `/Users/nicktag/Code/Projects/Phase999/CLAUDE.md`, an identical copy outside git, so both get the same edit

## Ticket #371, In Development lane, 2026-12-28

### Open

None

### Answered

- May `CLAUDE.md` be committed to this repo?
	- Answer (user): no. App functionality must not depend on `CLAUDE.md` rules, because a new user has a different setup. Both project `CLAUDE.md` edits were undone
- Should the search rule ship to every user, and where does it go?
	- Answer (user): it does not ship. It goes in the user's global `CLAUDE.md`, so it was also taken off this board's rules lists
- Should the rule say what to use before what not to use, and does it need a reason?
	- Answer (In Development agent): what to use first, then the ban with a short reason. The reason covers cases the rule doesn't name

## Ticket #371, Merge Request Review lane, 2026-12-29

### Open

None

### Answered

- Does `docs/bugs.md` need a new pattern or mitigation ticket for this?
	- Answer (Merge Request Review agent): no. The denials came from the user's own Claude Code setup, not from a bug in the app
- Does the feature map need an entry?
	- Answer (Merge Request Review agent): no. No app behavior changed

## Ticket #383 — Auto Run fails when the fetch from origin times out (In Development, 2026-12-29)

### Open

None.

### Answered

- Where does the IPC prefix go?
	- Answer (dev agent): every error in `src/stores/agentRuns.ts` goes through `ipcErrorMessage`, so headless runs, orchestrator starts and the ticket's saved run output lose it too
- Does #389 clash with this ticket?
	- Answer (orchestrator): both change `fetchOrigin`. Whichever merges second merges `origin/main` in and resolves it

## Ticket #383 — Auto Run fails when the fetch from origin times out (Merge Request Review, 2026-12-29)

### Open

None.

### Answered

- Can the retry mark a Hermes run interrupted while it is still launching?
	- Answer (Merge Request Review agent): yes, it could. Fixed: the 60-second Hermes limit now counts from `launchedAt`
- On an SSH machine, can the first fetch still be running when the retry starts?
	- Answer (Merge Request Review agent, from the code, not tested on a real host): yes, because only the local `ssh` is killed. Left as is: the run failed outright before, the next queued fetch could already overlap it, and the PRD keeps processes left over from a killed fetch out of scope

## Ticket #367, Idea lane, 2026-12-28

### Open

None

### Answered

- Which ticket sessions belong to a lane: the ticket's current lane, or the lane its agent was started in?
	- Answer (Idea agent): the current lane, matching the lane shown on each row
- The Lead belongs to the project, not a lane. What does a lane's modal show?
	- Answer (Idea agent): the project's one Lead, in every lane's modal
- Does the Unassigned lane get the button?
	- Answer (Idea agent): yes, it has an Auto Run button too

## Ticket #367, Product Requirements Document lane, 2026-12-28

### Open

None

### Answered

- Do the board's search and assignee filters limit a lane's modal?
	- Answer (PRD agent): no, same as the header's modal
- Does another lane's failed headless check show an error in this lane's modal?
	- Answer (PRD agent): no, only this lane's own check counts
- Where does a ticket with an unknown lane id appear?
	- Answer (PRD agent): under Unassigned, matching the lane shown on its row

## Ticket #367, Design lane, 2026-12-29

### Open

None

### Answered

- Where does the lane's name go in the modal?
	- Answer (agent default): in the title, "Open Tab: <lane name>"
- Do ticket rows keep the lane name on the right?
	- Answer (agent default): no, the title already says it
- Does "Lane orchestrators" become singular?
	- Answer (agent default): yes, with no count
- How do three buttons, the count and the badge fit at 200px?
	- Answer (agent default): all heading buttons shrink from 40px to 28px, with 4px gaps. No lane name gets less room than today

## Ticket #367, In Development lane, 2026-12-29

### Open

None

### Answered

- Where does focus go when the lane that opened the modal is no longer shown?
	- Answer (agent default): to the header's Open Tab button
- Why does the first Esc sometimes leave the modal open?
	- Answer (from the code): after keyboard use, the × button's tooltip opens on focus and takes the first Esc (`TitleTooltip.vue`, #250). Every modal does this, so it was left alone

## Ticket #367, Merge Request Review lane, 2026-12-29

### Open

None

### Answered

- Why did the Merge Request Review modal show no lane orchestrator while one was running?
	- Answer (from the running app): it runs as a background session, and the app's stored record for that lane is an old failed run. The header's full list leaves it out too, so this isn't caused by #367

## Ticket #386, Idea lane, 2026-12-29

### Open

None

### Answered

- Which status and priority should the New Project modal start on?
	- Answer (Idea agent): Active and None. A project you just created is one you are working on. Today it starts as Unknown and None
- Should the modal offer every status?
	- Answer (Idea agent): all except Hidden, because the project would disappear as soon as it was created

## Ticket #386, Product Requirements Document lane, 2026-12-29

### Open

None

### Answered

- What happens to the chosen values if the rescan fails or is cancelled?
	- Answer (PRD agent): the modal closes and an error banner names the project and both values, so the user can set them after a Scan. Holding them for a later scan is out of scope
- Can the path returned by `createProject` differ from the scanned one?
	- Answer (PRD agent): yes, reproduced with a symlinked scan directory. `createProject` will return the path the scanner records

## Ticket #386, Design lane, 2026-12-29

### Open

None

### Answered

- Are the two dropdowns side by side or stacked?
	- Answer (Design agent): side by side in the existing `.field-row`. The modal is still 520px wide at the 960px minimum window, so both fit
- How do the dropdowns look while the project is being created?
	- Answer (Design agent): all four fields dim to 0.55, like disabled buttons. The app has no disabled style for inputs, so the modal adds one
- What does the error banner say?
	- Answer (Design agent): path, both values, "weren't saved", what to do next, then the reason on its own line when there is one. "Run Scan" appears only when the project isn't listed

## Ticket #386, In Development lane, 2026-12-29

### Open

None

### Answered

- Does typing the parent directory in another letter case break the save?
	- Answer (In Development agent): it would have, because the scanner records the case on disk. `createProject` now resolves paths with `realpathSync.native`, which returns that case on macOS
- What if a scan is already running when Create is clicked?
	- Answer (In Development agent): Create stays disabled until it ends. That scan could miss the new folder and would clear the error banner
- Why might the new card not show after Create?
	- Answer (In Development agent): the Dashboard's saved filters still apply, so a Paused project stays hidden under the Active filter. Out of scope per the PRD

## Ticket #386, Merge Request Review lane, 2026-12-29

### Open

None

### Answered

- What happens if another scan starts while the folder is being created?
	- Answer (Review agent): Create waits for it to end, then runs its own rescan, so the choices are still saved
- Does running Scan still clear the "weren't saved" banner?
	- Answer (Review agent): yes, as accepted in the PRD. #399 covers messages that wipe each other across the app

## Ticket #396, Idea lane, 2026-12-29

### Open

None

### Answered

- When do a lane's and a ticket's Full auto combine to run unattended?
	- Answer (user, from the ticket): lane off wins over the ticket. So both must be on
- Does a lane that is on turn on a ticket that is off?
	- Answer (Idea agent): no. The ticket only covers the lane being off; the other direction is #346
- Which lane counts when a ticket moves?
	- Answer (Idea agent): the lane the ticket is in. An off lane starts no agent on arrival and does not move the ticket on when it finishes
- Does an off lane change the ticket's saved Full auto?
	- Answer (Idea agent): no. It is overridden while the ticket is there and applies again in a lane that is on

## Ticket #396, Product Requirements Document lane, 2026-12-29

### Open

None

### Answered

- Does a handoff start if its lane is turned off while it is queued?
	- Answer (PRD agent): no. Nothing is running yet, so the lane being off wins
- What does the ticket's Full auto button change while the lane overrides it?
	- Answer (PRD agent): the ticket's own saved value, as always
- Does an orchestrator in an off lane still list handoff tabs?
	- Answer (PRD agent): yes, for tickets that are on, but only lanes that are on. The ticket can still be moved into one
- What about a ticket in No status?
	- Answer (PRD agent): same rule. No status has no Full auto unless one was saved, so it counts as off

## Ticket #396, Design lane, 2026-12-29

### Open

None

### Answered

- How does the button show that the ticket is on but not applied?
	- Answer (Design agent): "Full auto: On · lane off", dashed and not filled. The label keeps the ticket's own value, because that is what a click changes. The lane's name is in the tooltip and the hint, since long names don't fit the header
- Does the hint show when the ticket has no Next Lane?
	- Answer (Design agent): yes, while the lane overrides it. It is the only visible text in the ticket window that names the lane
- Does the "ready" badge replace the overridden badge once the work is done?
	- Answer (Design agent): no, both show. One says why the ticket stopped, the other where it goes next

## Ticket #396, In Development lane, 2026-12-29

### Open

None

### Answered

- What happens to a queued handoff whose lane the active workflow hides when the queue frees up?
	- Answer (In Development agent): it starts as before, using the lane as it was when queued. The board can't show whether a hidden lane was turned off
	- Changed (Merge Request Review agent): it waits until the lane is visible again, then follows the lane's Full auto. The old answer could start an agent in a lane that was off
- Where does the release note go, since no version is set yet?
	- Answer (In Development agent): in the pull request body under Release notes, for the Release lane to copy

## Ticket #396, Merge Request Review lane, 2026-12-29

### Open

None

### Answered

- Does the "Full auto paused" notice show when the active workflow hides the ticket's lane?
	- Answer (Merge Request Review agent): yes, from the ticket's own Full auto. The board doesn't have the hidden lane's setting

## Ticket #389, Idea lane, 2026-12-29

### Open

None

### Answered

- Why did the app miss moves like #367 and #383?
	- Answer (Idea agent, throwaway store test): a save returns the whole ticket row, so a lane an agent just changed is taken in without a hand-off check. Moves made while the app is closed are missed too. Which one hit #367 and #383 is not proven
- Should a Full auto ticket with no run be started or flagged?
	- Answer (Idea agent): flagged, with a Start button. The database doesn't record who moved a ticket, so the app can't tell a missed hand-off from a ticket the user dragged or just wrote
- Does #383 already cover the retry?
	- Answer (Idea agent): no. It retries a timed-out fetch once inside a launch. #389 retries the whole launch later

## Ticket #389, Product Requirements Document lane, 2026-12-29

### Open

None

### Answered

- Is a PRD required?
	- Answer (PRD agent): yes. It changes when agents start by themselves, and a wrong rule opens two agents on one ticket. PRD: `docs/prd/t389-retry-full-auto-launch.md`
- How does the app know that no tab was opened?
	- Answer (PRD agent): it can't today, because one error covers preparing and opening tabs. The main process has to report which step failed and whether the cause can pass
- What happens with an error the app doesn't recognise?
	- Answer (PRD agent): no automatic retry. It shows "Launch failed" with Retry
- With two windows open, which one retries?
	- Answer (PRD agent): the one whose launch failed. It refreshes from the database first, so a run another window saved cancels the retry. #381 is still in Backlog and has settled nothing
- Should orchestrator prompts mention Retry and Start?
	- Answer (PRD agent): no. No generated text or prompt file on this board tells the user to start agents
- Which lanes count as agent lanes for "No agent started"?
	- Answer (PRD agent): lanes whose prompt or prompt file has text. Four lanes on this board have an empty prompt file and must not be flagged

## Ticket #389, Design lane, 2026-12-29

### Open

None

### Answered

- Where do the labels and buttons go?
	- Answer (agent default): in a block under the card's title, and boxed between the title and Details in the ticket
- What does "Launch failed" say when no retry is coming?
	- Answer (agent default): nothing about retries. Another window may hold one, so "won't try again" could be wrong
- Does the next retry count down?
	- Answer (agent default): no, it shows a clock time
- Does "Last agent run" repeat the reason?
	- Answer (agent default): no, it is hidden while "Launch failed" shows

## Ticket #389, In Development lane, 2026-12-29

### Open

None

### Answered

- Does "No agent started" show in No status?
	- Answer (Development agent): no. Full auto hand-offs never start an agent there
- Does "Launch failed" from an earlier visit show when a ticket returns to the lane?
	- Answer (Development agent): no. The move cleared it, so the ticket counts as having no run and shows "No agent started" after 2 minutes
- Should a hand-off clear an error banner that is already showing?
	- Answer (Development agent): no. A hand-off that arrives with a failed save would hide that save's error. Pressing Retry or Start does clear it
- Does a failed save start an agent for the user's own drag when only part of it was saved?
	- Answer (Development agent): no. A lane this window wrote never counts as an outside move
- Was a successful launch tested in the real app?
	- Answer (Development agent): no, only in unit tests, because it would open a real agent tab. Failure, retry, Retry, Start and both labels were checked in an isolated copy of the app

## Ticket #389, Merge Request Review lane, 2026-12-29

### Open

None

### Answered

- What does a due retry do when the board can't be read?
	- Answer (Merge Request Review agent): it waits another minute and checks again, so it can't start a ticket another window already started
- Is a remote clone that hit its time limit retried?
	- Answer (Merge Request Review agent): no, although the PRD lists time limits as a cause that can pass. git may still be cloning on the machine, and the retry would accept the unfinished folder. #408 fixes the clone itself
- What happens to a retry when #396's lane setting turns Full auto off, or the active workflow hides the lane?
	- Answer (Merge Request Review agent): a lane with Full auto off drops the retry and shows no label. A hidden lane holds the retry until the lane is visible again

## Ticket #385, Idea lane, 2026-12-28

### Open

None

### Answered

- Which agents get the x?
	- Answer (Idea agent, from the ticket's "each agent"): every row in both Open Tab modals: Lead, lane orchestrators and ticket agents
- Does the x ask for confirmation?
	- Answer (Idea agent): yes, as Kill agent does. It sits next to a one-click row, and ending an agent interrupts its work
- Can Kill agent's code end every session in the list?
	- Answer (Idea agent, from the code): no. It needs a saved session id, which orchestrators in a tab don't have. Those have to be ended by closing the tab
- Can the app close a terminal tab today?
	- Answer (Idea agent, from the code): no. Only the orchestrator prompt has close commands, so this needs a new IPC call
- Is Warp covered?
	- Answer (Idea agent): no. Warp can't list its tabs, so its sessions never appear in these modals

## Ticket #385, PRD lane, 2026-12-28

### Open

None

### Answered

- Does it need Design?
	- Answer (PRD agent, Next Lane rule 1): yes. New button, confirmation, closing state and error message
- How is an orchestrator in a tab ended without a saved session id?
	- Answer (PRD agent): by the processes on its tab's tty. Its session name is on the process too, but a headless orchestrator of the same lane can share it
- Does Terminal need the ⌘W keystroke?
	- Answer (PRD agent): only when the tab is still open and shares its window. It needs the Accessibility permission Auto Run already needs there
- Does closing a tab end an orchestrator on another machine?
	- Answer (PRD agent): expected yes. Claude Code exited about 2 s after its terminal went away in a local test. Development must check it over ssh
- Do terminals ask about a running process on close?
	- Answer (PRD agent): the session is ended first, so there should be nothing to ask about. Development must check it in all three terminals
- Does the confirmation warn that a closed orchestrator leaves its ticket agents unwatched?
	- Answer (PRD agent): yes

## Ticket #385, Design lane, 2026-12-28

### Open

None

### Answered

- Does retrying a tab that wouldn't close ask for confirmation again?
	- Answer (Design agent): no. The agent has already ended, so there is nothing left to lose
- How does the Dashboard tell apart two projects with the same lane name or ticket number?
	- Answer (Design agent): the confirmation names the project
- Should the confirm button be red?
	- Answer (Design agent): `ConfirmDeleteModal` means it to be, but `button.secondary` overrides `.danger`. Left alone because it also affects the delete and Kill agent dialogs

## Ticket #385, In Development lane, 2026-12-28

### Open

None

### Answered

- How is a Terminal tab recognised after its agent ends?
	- Answer (Development agent): by window id and tty, not by title. The shell can rename the tab once the agent is gone. A finished tab also keeps its old tty name, which macOS gives to the next new tab, so a tab with no processes is never signalled
- What happens when an iTerm2 tab can't be found by name?
	- Answer (Development agent): its row stays with a message, because the agent may have renamed it. The PRD said the row goes away
- Where does a failure show when the modal was closed before the close finished?
	- Answer (Development agent): in the app's error banner, as a failed Lead start does. There is no row left to show it under
- Does closing the local tab end an orchestrator on another machine?
	- Answer (Development agent): not checked. No SSH host could be logged in to on 2026-12-28

## Ticket #385, Merge Request Review lane, 2026-12-28

### Open

None

### Answered

- Can closing an orchestrator on another machine ship without a test on a second machine? (asked through the Lead Orchestrator)
	- Tested by the review agent over a real ssh connection to a temporary sshd on this Mac: ending the local `ssh -t` ended the remote Claude Code session in 6 to 8 seconds
	- Not covered: a machine that stops answering. The app doesn't check the remote process, so the row goes away as closed while the agent may keep running there until that machine notices the lost connection
	- User (2026-12-29): create a ticket for that test. Created #398
	- Answer (user, 2026-12-29): yes, merge #401 and leave that test to #398
- What does × do when the ticket was started again while the window was open?
	- Answer (review agent): nothing is closed, and the row says to reopen the window
- What does × do on a headless run without a session id?
	- Answer (review agent): it says the app can't end it. #388 covers ending those

## Ticket #391, Idea lane, 2026-12-29

### Open

None

### Answered

- Why did the release bump before it noticed the missing token?
	- Answer (Idea agent, from the code): `mise run release:minor` runs `npm version` first, and the token check is part of `bun run release`, which comes after it
- Where can the check go so that nothing changes on a failure?
	- Answer (Idea agent, tested with npm 10.9.8): a `preversion` script in `package.json`. When it fails, npm makes no version change, commit or tag
- Why was there no token when `gh` is signed in?
	- Answer (Idea agent, from the code): the terminal check reads only environment variables. The Release dialog also tries `gh auth token`
- How does an unfinished release resume?
	- Answer (Idea agent): through the Release dialog, which already does it (#353). The terminal command refuses to bump again and says so

## Ticket #391, Product Requirements Document lane, 2026-12-29

### Open

None

### Answered

- How do we prove the token can write without creating anything?
	- Answer (PRD agent, tested): request `info/refs?service=git-receive-pack` on the repo with the token. 200 on our repo, 403 on a repo without write access, 401 for an invalid token. Not tested with a fine-grained token
- Should the Release dialog list unpushed commits on local `main` as a blocker?
	- Answer (PRD agent): yes, for a new batch only. Otherwise the run stops at the build step. A resume is ahead of origin by design
- Does `bun run release` check that `main` is level with origin?
	- Answer (PRD agent): no, only the pre-bump check does, so a resume is not blocked

## Ticket #391, Design lane, 2026-12-29

### Open

None

### Answered

- Should the unpushed commits blocker list the commits, or only count them?
	- Answer (Design agent): list them, one per line. The user can see what they would push, and the detail slot already scrolls
- Does `ReleaseDialog.vue` need a change to show the new text?
	- Answer (Design agent, from the code): no
- Does "Run again" work after the user fixes the token?
	- Answer (Design agent, from `electron/github.ts`): not today. The app caches the token until it quits, so the dev agent must look it up again at each check

## Ticket #391, In Development lane, 2026-12-29

### Open

None

### Answered

- What does the pre-bump check do when GitHub answers 404 for the release but the repo may be hidden from the token?
	- Answer (Development agent): it also asks for the repo. Only a visible repo makes the 404 mean unpublished. Otherwise the check stops on the token, or says the release was not checked
- Can the dialog tell a pre-bump stop from the same check failing inside `bun run release`?
	- Answer (Development agent): yes, by the tag. With the new version's tag present, the dialog keeps the usual "failed" message
- Does the write check refuse a fine-grained token with read-only Contents?
	- Not tested: only the user can create such a token. Checked against GitHub: a `gh` token passes on this repo and gets 403 on one it can't write to, and an invalid token gets 401

## Ticket #391, Merge Request Review lane, 2026-12-29

### Open

None

### Answered

- What happens when the tag is only on origin?
	- Answer (Merge Request Review agent): the terminal said to resume in the dialog, but the dialog only looked for a local tag. Fixed: the dialog fetches the tag first
- Can the dialog finish a tagged release when `main` has newer commits and no ticket is ready?
	- Answer (Merge Request Review agent, from the code): no, #353 blocks it on purpose. Left as is, #415 covers it
- Does the dialog show the new text correctly in the running app?
	- Answer (Merge Request Review agent, tested): yes, for main ahead, main diverged and a run the check stopped. Used a throwaway repo, a fake origin and a fake token. The stopped run left the version, commits and tags unchanged

## Ticket #390, Idea lane, 2026-12-29

### Open

None

### Answered

- Is changing the app's ticket query enough?
	- Answer (Idea agent): no. This board's Release lane has a saved prompt with its own copy of the query, so that prompt must change too
- What happens to the tickets that were skipped?
	- Answer (Idea agent, from the ticket's stamping rule and the git tags): #354, #363, #364, #365 and #366 get 0.17.0 and move to Done. #338 and #340 are in no tag yet, so they join the next release
- Is the Release button's stamping gap fixed in this ticket?
	- Left for the PRD agent. Suggested: yes

## Ticket #390, Product Requirements Document lane, 2026-12-29

### Open

None

### Answered

- Is the Release button's stamping gap fixed in this ticket?
	- Answer (PRD agent, as the ticket suggests): yes. Each ticket gets its own version there too, so the dialog's text needs Design
- Did #354, #363, #364, #365 and #366 ship in 0.17.0?
	- Answer (PRD agent, from git and GitHub): no. The v0.17.0 tag is only on this Mac and has no GitHub release. A tag counts as shipped only once its release is published

## Ticket #390, Design lane, 2026-12-29

### Open

None

### Answered

- How does a ticket row show a version that differs from the run's?
	- Answer (Design agent): "Shipped in v0.16.0" on the row's existing second line, in an "Already shipped" group. Under "Ships" it would contradict the summary's count
- Does the move step list every version?
	- Answer (Design agent): no. "4 tickets, each stamped with its own version" fits one line for any number of versions, and the rows show which
- Is "No tickets moved" still true when the move step fails?
	- Answer (Design agent, from the PRD's one write per version): not with mixed versions. It says "Some tickets may not have moved"
- Can a resume run with only shipped tickets in the lane?
	- Answer (Design agent): yes, as today. It finishes a release that was already started, so it isn't a new build

## Ticket #390, In Development lane, 2026-12-29

### Open

None

### Answered

- Is the saved Release prompt changed in this lane?
	- Answer (Development agent, from the PRD): no. It is applied once the code is merged. The text is in `docs/prd/t390-release-lane-prompt.md`
- What if a new version would hold only tickets that already shipped?
	- Answer (Development agent): the check is blocked with "No ticket is ready". It can only happen when the version on main has no tag, because otherwise those tickets are stamped first
- Does a shipped ticket need a feature map entry or a merge commit on main?
	- Answer (Development agent): no. Both checks are for what gets built
- Does "Run again" start by itself when a ticket's version changed since the stopped run?
	- Answer (Development agent): no. It shows the confirm view, as it does for a changed batch
- Was it checked against the real board?
	- Answer (Development agent): yes, read-only. All seven tickets from the ticket count as unreleased, and the button would resume v0.17.0 with every ticket in the lane. The dialog was checked in an isolated copy of the app

## Ticket #390, Merge Request Review lane, 2026-12-29

### Open

None

### Answered

- Did the new Release prompt's version stamp reach the live database?
	- Answer (review agent): yes when the app launches the orchestrator, because the old quoted path is swapped at launch. An agent reading the file itself would have used the old database, so the file now uses `{{database_path}}` and `{{project_path}}`. A test checks the launched text
- May the new Release prompt be saved to the board?
	- Not yet. The Lead Orchestrator is asking the user. Nobody runs the PR's prompt SQL until the user approves it
- Do #391's release checks and this ticket's disagree?
	- Answer (review agent): no. #391 fetches the current version's tag, and this ticket now fetches any other published version tag the checkout is missing. Unpushed commits block a new version only, so shipped tickets can still be moved
- Which review findings were left as they are?
	- Answer (review agent): a repo with more than 100 GitHub releases could miss an old version, and this repo has under 20. A failed local `git tag` call counts as "not shipped", the same as the existing git checks in that file

## Ticket #397, Idea lane, 2026-12-29

### Open

None

### Answered

- Are variables per board or app-wide?
	- Answer (Idea agent, from how settings work): per board, like Standing Answers and the rules lists. App-wide variables are out of scope
- What happens when a key matches a built-in token such as `{{next_lane}}`?
	- Answer (Idea agent): the key is refused, so existing prompts keep working
- Is the saved ticket or prompt text changed?
	- Answer (Idea agent): no. Variables expand only in the text sent to an agent when it starts
- Do ticket titles expand?
	- Answer (Idea agent, from the code): no. Tab and session names come from the ticket, and orchestrators match on them
- Can variables hold secrets?
	- Answer (Idea agent): no. Values are plain text and go into prompts, and the section says so

## Ticket #397, Product Requirements Document lane, 2026-12-29

### Open

None

### Answered

- Can a value be empty?
	- Answer (PRD agent): no. `run {{A}}` would silently become `run `, so it is refused with a message
- Can a value have more than one line?
	- Answer (PRD agent): no. Pasted line breaks become spaces. Longer text already has rules and markdown files
- Does the Lead orchestrator's own markdown file expand variables?
	- Answer (PRD agent): yes. It is part of the Lead prompt, and the lane files expand
- Do built-in tokens start working in standing answers, Next Lane rules or the Lead prompt?
	- Answer (PRD agent, from the ticket): no. Only the board's variables expand there
- How do existing Postgres databases get the new column?
	- Answer (PRD agent, from the code): the server adds it at startup if it is missing. There is no upgrade step today, and a version bump would make the app and server refuse each other

## Ticket #397, Design lane, 2026-12-29

### Open

None

### Answered

- When is a row saved?
	- Answer (Design agent): on Enter, or when focus leaves the row. Saving after each box would refuse every new variable before its value is typed
- What happens to a refused entry when Settings closes?
	- Answer (Design agent): it is dropped. Only a valid unsaved edit is saved, as the PRD says
- Why is Design 1 an HTML mock and not a Stitch screen?
	- Answer (Design agent): Stitch timed out and saved no screen, as on earlier tickets

## Ticket #397, In Development lane, 2026-12-29

### Open

None

### Answered

- What happens to a half-typed row when the user switches to another app, e.g. to copy a URL?
	- Answer (Development agent): it stays as it is with no message. A row that is already valid is saved
- What happens when the app later adds a built-in token with a name someone already saved?
	- Answer (Development agent): the built-in wins in prompts, and the next change to the list is refused with a message naming that key until it is renamed or deleted
- Does the Go server refuse built-in names?
	- Answer (Development agent, from the PRD): no. It checks shape, key format, duplicates and empty values. The app refuses built-in names before saving to the API
- Was a real launch checked?
	- Answer (Development agent): yes, one headless ticket run on a scratch board. The prompt had the values filled in and the title as typed. Orchestrator, Lead and remote prompts were checked in unit tests only

## Ticket #397, Merge Request Review lane, 2026-12-29

### Open

None

### Answered

- What happens to a variable whose save fails?
	- Answer (review agent): it stays on screen as typed, with "Not saved: the board could not be updated. Press Enter to try again."
- Does the Go server alter the `projects` table at every start?
	- Answer (review agent): no. It looks for the column first and adds it only when it is missing, so a start doesn't need table ownership or wait for readers

## Ticket #392, Idea lane, 2026-12-29

### Open

None

### Answered

- Does the app hold the waiting ticket's move, or its agent's start?
	- Answer (Idea agent, from the code): the start. Agents write lane moves straight to the database, so the app can't refuse one
- When is an awaited ticket finished?
	- Answer (Idea agent): its PR is merged, or it is in a lane that counts as closed. The second covers tickets with no PR
- Does this bring back the merge gate that #127 removed?
	- Answer (Idea agent): no. That was a lane setting about the ticket's own PR. This is set per ticket, about another ticket, and off by default

## Ticket #392, Product Requirements Document lane, 2026-12-29

### Open

None

### Answered

- Which lane holds the ticket when none is picked?
	- Answer (PRD agent): the board's `in-development` lane, by id. A board without it needs a pick
- How does an awaited ticket's docs PR not end the wait?
	- Answer (PRD agent): the merge must be later than the awaited ticket's first entry into the hold lane or a later one
- Is the wait worked out each time or stored?
	- Answer (PRD agent): the list of tickets still awaited is stored and shrinks as they finish. The check runs on every write, refresh and app load
- What does starting a held ticket by hand do?
	- Answer (PRD agent): Run asks first and then clears the wait. Lane Auto Run skips held tickets, even checked ones
- Does clearing a wait by hand start the agent?
	- Answer (PRD agent): no. Only a finished or deleted awaited ticket starts it
- What stops two open windows from both starting the agent?
	- Answer (PRD agent): clearing the last wait is a conditional write, and only the window whose write succeeds starts it

## Ticket #392, Design lane, 2026-12-29

### Open

None

### Answered

- How does a held card look different from one that waits in an earlier lane?
	- Answer (Design agent): outlined `waits for #341` before the hold lane, filled `held · waits for #341` in it or later
- How are awaited tickets picked?
	- Answer (Design agent): a native select of open tickets grouped by lane. Loops are greyed out with the reason, so the app rarely has to refuse anything
- What happens on a board with no default hold lane?
	- Answer (Design agent): the ticket list is off until a hold lane is picked
- Where does the Run warning go?
	- Answer (Design agent): in the Auto Run dialog that Run already opens, with the button reading "Run anyway"
- Does the New ticket modal get these fields?
	- Answer (Design agent): no. They are set on the ticket once it exists, or through `pt ticket create`

## Ticket #392, In Development lane, 2026-12-29

### Open

None

### Answered

- Does deleting a ticket rewrite the waits that name it in the same write, as the PRD says?
	- Answer (Development agent): no. The deleted number stays until the check that runs right after the delete, which counts a missing ticket as finished. Rewriting it in the delete would erase what tells the app to start the held ticket
- Where are waits checked for loops and unknown tickets?
	- Answer (Development agent): in both backends, so the app and `pt` get the same refusals. A raw SQL write still skips them
- What happens to a Postgres database on the old schema?
	- Answer (Development agent): the server adds the two columns when it starts, instead of refusing the database
- What does Run do when the wait changed in another window meanwhile?
	- Answer (Development agent): nothing starts, and a notice asks the user to check the ticket and run it again

## Ticket #392, Merge Request Review lane, 2026-12-29

### Open

None

### Answered

- Does a version 12 database end at 13 with all three new columns, with and without #397's `variables_json`?
	- Answer (review agent): yes. SQLite was checked on two copies of the live database, Postgres by `TestEnsureSchemaUpgradesVersion12` in CI
- What happens to a wait whose lane or hold lane is hidden by the active workflow?
	- Answer (review agent): nothing until that workflow is shown again. Ending it while hidden cleared the wait without starting the agent
- Can a hold lane be cleared on a board with no default one while the ticket still waits?
	- Answer (review agent): yes, or the lane couldn't be deleted. The ticket is then held in every lane, as the PRD says
- What if the Go API's answer to the write that ends a wait is lost?
	- Answer (review agent): the error names the ticket and says to start it with Run. The app can't tell its own write from another window's, so starting by itself could start two agents. #389 covers missed launches

## Ticket #380, Idea lane, 2026-12-28

### Open

None

### Answered

- Does "url path" mean a web address or a file on this Mac?
	- Answer (Idea agent, assumed): a local file path, like the markdown file fields. Running downloaded code for every ticket is a security risk; web addresses can be added later
- Does the script only get saved, or does it run?
	- Answer (Idea agent, from the ticket): it runs in place of the agent. The N/A note says "no agent or script will run"
- Are the Agent and Orchestrator choices linked?
	- Answer (Idea agent, from the ticket): no. Each section has its own control
- Who moves the ticket after a script finishes?
	- Answer (Idea agent, assumed): the script, as agents do today

## Ticket #380, Product Requirements Document lane, 2026-12-29

### Open

None

### Answered

- How do the ticket's details reach the script?
	- Answer (PRD agent): `PHASE999_*` environment variables, quoted because titles can come from GitHub issues
- How does a terminal script report its exit code?
	- Answer (PRD agent): the tab exit marker stores the code. Today it records only that the command ended
- Do scripts run on remote machines?
	- Answer (PRD agent): no, the launch is refused with a message
- Which Auto Run settings hide for a script or nothing?
	- Answer (PRD agent): agent, model and machine. A script keeps shell, worktree and next lane
- Does a script that exits 0 move its ticket?
	- Answer (PRD agent, following the Idea agent): no, in a tab or headless. A successful headless agent does complete its ticket (`runTicketAgent`), so scripts must skip that step
- Can a published lane bring a script with it?
	- Answer (PRD agent): no. The path is blanked like the markdown paths, so the lane won't launch until someone enters one

## Ticket #380, Design lane, 2026-12-29

### Open

None

### Answered

- How does the control avoid toggling the section it sits on?
	- Answer (Design agent): it is placed beside the `<details>`, over the heading row, not inside the `<summary>`
- How does the user change a remote machine if Machine is hidden for scripts?
	- Answer (Design agent): Machine shows again when a remote machine is saved, with a message to choose Local
- Can the eye menu hide the script path?
	- Answer (Design agent): no. On Script or None the section always shows
- What does ▶ Run say on a lane whose Agent section is None?
	- Answer (Design agent): that nothing runs for its tickets. "Nothing runs in this lane" would be wrong when the orchestrator still runs

## Ticket #380, In Development lane, 2026-12-29

### Open

None

### Answered

- Do the new columns need a schema version?
	- Answer (In Development agent): no. They have defaults and are added when missing, so version 12 stays. #392 takes 13
- How long may a script's command be in a terminal tab?
	- Answer (In Development agent, from the Ghostty test): macOS drops a typed line over 1024 characters, and the variables pass that. The command goes in a file beside the exit marker and the tab runs that file, which deletes itself
- Does a script's tab close when the script ends, as agent tabs do?
	- Answer (In Development agent, from the PRD): no. "Terminal output stays in the tab", so the tab stays open
- Does cloning a workflow on the same board blank the script paths?
	- Answer (In Development agent, assumed): no. The PRD's "a cloned script lane refuses to launch" sits under publishing, where the path may not exist on the other board. A same-board clone already copies its prompts
- Which tickets does an orchestrator script get when the Agent section is None?
	- Answer (In Development agent, assumed): the ones the launch would have run, in `PHASE999_TICKET_IDS`
- What does Ctrl-C in a terminal script's tab count as?
	- Answer (In Development agent): failed, exit code 130. Closing the tab counts as interrupted
- Does a script follow the machine a ticket last ran on in Full auto?
	- Answer (In Development agent): no. Only a machine set on the ticket, the lane or the board counts, since scripts never run remotely
- How long does a headless script run?
	- Answer (In Development agent): until it ends, is stopped, or the app quits. Time limits are out of scope

## Ticket #380, Merge Request Review lane, 2026-12-29

### Open

None

### Answered

- What does an automatic start after a wait (#392) do in a lane set to Script or None?
	- Answer (review agent, from the running app): Script runs the ticket's script. None ends the wait and starts nothing, with the notice "#N is ready to run"
- Does a refused script launch end a held ticket's wait?
	- Answer (review agent): no. The script is checked first, so the ticket keeps waiting
- What happens to a finished orchestrator script's tab when the script starts again?
	- Answer (review agent): it closes first, so a lane has one. It stays open when something runs in it
- What does `PHASE999_DATABASE_PATH` hold when the board is on the API?
	- Answer (review agent): nothing. The local file is not the board there, so a script's write would have been lost
- Can Get update turn a lane to Script while an older path is still saved on it?
	- Answer (review agent, from the PRD): yes, R11 keeps the local path. The publisher can't choose or change the file

## Ticket #342, Merge Request Review lane, 2026-12-29

### Open

- `in-dev/basic` and `prd/clear` don't match their lane prompts on either backend. Update the cases in this PR, or in their own ticket? The lane's orchestrator is asking the user

### Answered

- Do the edits to `SwimlaneAgentPrompt/` stay within what the ticket names?
	- Answer (review agent, from the diff): yes. Only the P6 query lines and the P7 line changed. The `<db>` placeholder went with the P6 query, which the ticket says to replace with `{{ticket_state}}`
- Does a session resumed after a switch to the API learn that the SQLite file is out of date?
	- Answer (review agent): it does now. The resume prompt carries the "not live" lines for runs on this Mac

## Ticket #434, Idea lane, 2026-12-30

### Open

None

### Answered

- Which failures does the ticket mean? It was filed without details
	- Answer (Idea agent, from running the evals): the 8 prompt sync failures and the tracker permission failures. `in-dev/basic` and `prd/clear` stay in #432
- Should the lane prompt files be made to match the live board again?
	- Answer (Idea agent, from #175): no. The files are extra context the app never writes, so the check is out of date. The evals should use the live prompts
- Should a plain `bun run eval` keep the Run button's permissions?
	- Answer (Idea agent): no, it can't pass that way. An empty `EVAL_EXTRA_ARGS` keeps that mode available

## Ticket #434, Ticket Points lane, 2026-12-30

### Open

None

### Answered

- Is it a 3, and should it be split?
	- Answer (Ticket Points agent): 3, not split. Both fixes change `runCaseAgent` and the README, and the full eval run needs both
- Which prompt does a case get when its lane isn't on the live board, like `github-value-determination`?
	- Answer (Ticket Points agent): the committed file, with the source recorded per lane in the results

## Ticket #434, Product Requirements Document lane, 2026-12-30

### Open

None

### Answered

- Which checkout do the lane markdown files come from, when the live board stores absolute paths into the main checkout?
	- Answer (PRD agent): the checkout running the evals, so a file edited on a branch can be graded there
- Do lane routes come from the live board too?
	- Answer (PRD agent): no. They stay in `board.json`, since the cases expect its lanes. Live Idea goes to Ticket Points, `idea/clear` expects `prd`
- Do board-wide agent rules, standing answers and board variables go into the eval prompt?
	- Answer (PRD agent): no. They belong to the board, and some need an orchestrator, which evals don't have
- Does the default `--allowedTools` apply to every `EVAL_AGENT`?
	- Answer (PRD agent): no, Claude only. It is a Claude flag

## Ticket #403, Idea lane, 2026-12-30

### Open

None

### Answered

- Is the limit a board setting or an app setting?
	- Answer (Idea agent): one per Mac, shared by every board. The load comes from all boards together
- What is the default?
	- Answer (Idea agent): 3, from 1 to 10. Five at once failed on 8 cores. 3 is a guess, not measured
- When does a queued ticket get its turn?
	- Answer (Idea agent): when an earlier agent's process is found, its launch fails, or 60 seconds pass since its tab opened
- Does the limit also cap how many agents run?
	- Answer (Idea agent): no. The ticket asks for a limit on starting. A cap on running agents would be its own ticket
- Do ▶ Run and Resume on one ticket wait in the queue?
	- Answer (Idea agent): no, they start straight away

## Ticket #403, Ticket Points lane, 2026-12-30

### Open

None

### Answered

- Can this 5-point ticket be split?
	- Answer (Ticket Points agent): yes. The Settings control is #435 and headless Auto Run is #436, 2 points each. Both wait for #403 to merge
- Does "Waiting to start" get its own ticket too?
	- Answer (Ticket Points agent): no. Without it, waiting tickets would show as running or failed

## Ticket #403, PRD lane, 2026-12-30

### Open

None

### Answered

- Where does the queue live?
	- Answer (PRD agent, from the code): in the main process, which every desktop window shares. The browser build is a separate process, so it has its own queue and limit
- How does an orchestrator learn that a ticket is still waiting?
	- Answer (PRD agent): the app adds a section to its prompt. Until a ticket starts, the ticket query doesn't show the tab title listed for it
- How does a split batch keep one `git fetch`?
	- Answer (PRD agent): the fetch runs once, before the orchestrator opens and the tickets join the queue. If it fails, the whole batch fails, as today
- Do lane scripts take a slot?
	- Answer (PRD agent): ticket scripts do, orchestrator scripts don't. A script is up when its tab's process is found
- Is a slot free as soon as the agent's process shows up?
	- Answer (PRD agent): no, after two checks 5 seconds apart. The process shows up before the agent has loaded. The 5 seconds are a guess, not measured
- Can the queue start an agent that has no tab? (asked by the PRD orchestrator, for #436)
	- Answer (PRD agent, from the code): yes, and it adds no work to #403. The queue gives a ticket its turn, and the window that queued it does the launch. The slot is freed by the process check, which finds headless agents by the same session id

## Ticket #403, Design lane, 2026-12-30

### Open

None

### Answered

- What does the button that takes a ticket out of the queue say?
	- Answer (Design agent): "Don't start". "Cancel" already means "discard my edits" in the ticket, and "Skip" is used in the Auto Run notices
- Does a waiting ticket show the limit or its place in line?
	- Answer (Design agent): no. Both can change while it waits
- What happens to the "separate window" checkbox where tickets open later?
	- Answer (Design agent): in iTerm2, Terminal and Warp it is fixed, with the reason under it. Ghostty keeps it
- How do several failures from one batch stay readable?
	- Answer (Design agent): one error banner with a line per ticket, until it is dismissed

## Ticket #403, In Development lane, 2026-12-30

### Open

None

### Answered

- Is the 5-second gap between the two checks long enough?
	- Answer (In Development agent, measured): yes on the 8-core Mac. 8 Claude Code agents plus an orchestrator took 29 seconds to start and the load went from 4.5 to a peak of 16
- When do tickets on another machine start in a mixed batch?
	- Answer (In Development agent): with the orchestrator, before the local tickets join the queue. They put no load on this Mac

## Ticket #403, Merge Request Review lane, 2026-12-30

### Open

None

### Answered

- Does a ticket's turn wipe text being typed in an open ticket?
	- Answer (review agent, checked in the app): no. The focused field keeps its draft through every turn, its own start included, and saves
- What happens to waiting tickets when the browser build loses its server?
	- Answer (review agent, checked in the app): the page puts them back in line when it reconnects. After a restart with 5 waiting, all 8 ended up running

## Ticket #409, Idea lane, 2026-12-30

### Open

- None

### Answered

- Which format should Created use?
	- Answer (Idea agent, from the code): the same one as Updated beside it, `formatDateTime`, which includes seconds
- Do stored created dates need a schema change or backfill to include seconds?
	- Answer (Idea agent, from the live database): no. All 661 rows already hold a full ISO timestamp with milliseconds
- Do other dates shown without a time change too?
	- Answer (Idea agent, from the ticket title): no. The ticket names only a ticket's created date, so the stores and dashboard stay as they are

## Ticket #409, Ticket Points lane, 2026-12-30

### Open

- None

### Answered

- How many points and tokens is this ticket?
	- Answer (Ticket Points agent, from the code): 1 point, about 60,000 tokens. It is one formatter call, its import and one test
- Should it be split into smaller tickets?
	- Answer (Ticket Points agent, from the lane prompt): no. Only tickets at 3 points or higher are split

## Ticket #409, Product Requirements Document lane, 2026-12-30

### Open

- None

### Answered

- What is the narrowest width the longer Created text must fit?
	- Answer (PRD agent, from the code): 280px, the graph side panel's minimum (`GRAPH_PANEL_MIN_PX`)

## Ticket #409, Design lane, 2026-12-30

### Open

- None

### Answered

- Does the longer Created text need new CSS?
	- Answer (Design agent, measured in a static mock): no. At 760, 440 and 280px, with and without a running agent, nothing overlaps or leaves the footer
- Is it OK that each date wraps before "AM" at the 280px minimum?
	- Answer (Design agent default): yes. Updated already wraps like this today, and the buttons stay clear

## Ticket #409, In Development lane, 2026-12-30

### Open

- None

### Answered

- Does the footer fit in the running app, not only in the static mock?
	- Answer (In Development agent, measured in the test app with an agent running): yes. Nothing overlaps or leaves the footer at the default 760px, at the app's 960px minimum window, or with the panel styles at 440 and 280px

## Ticket #409, Merge Request Review lane, 2026-12-30

### Open

- None

### Answered

- Did the review change the code?
	- Answer (review agent): no. The code and security reviews had no findings. Only the feature map's Timestamps line was out of date, and it now describes the time and the wrap at 280px

## Ticket #434, In Development lane, 2026-12-30

### Open

None

### Answered

- Why does `in-development/basic` still fail with both fixes in?
	- Answer (In Development agent, from the full eval run): the case requires `worktree_path` on the ticket, and neither the saved prompt nor the lane file asks for it. Added to #432, as the PRD says to
- What do evals do with a live lane whose saved prompt is blank?
	- Answer (PRD): use the committed file as the prompt

## Ticket #434, Merge Request Review lane, 2026-12-30

### Open

None

### Answered

- Should the default permissions allow every `rtk` command, as the PRD lists?
	- Answer (review agent): no. `rtk proxy` runs any command, so it would get past the PRD's own rule that the real `/usr/bin/osascript` stays blocked. Only the forms the hook writes for common commands are allowed
- What happens when a live prompt names the real ticket database?
	- Answer (review agent): the app's own quoted path is swapped for the sandbox one, as in a real launch. Any other spelling fails the case before its agent starts

## Ticket #435, Idea lane, 2026-12-30

### Open

None.

### Answered

- Does the control show when rendering is forced off?
	- Answer (idea agent, from the code): yes. The Rendering control hides itself then, so the limit gets its own component
- What does a saved number outside 1 to 10 mean?
	- Answer (idea agent): 3, the same as a missing or broken file. The rendering setting in the same file is kept

## Ticket #435, Ticket Points lane, 2026-12-30

### Open

None.

### Answered

- Is 2 points still right, and does the ticket need splitting?
	- Answer (ticket points agent, from the code): yes, 2 points and about 130,000 tokens. It touches one settings file, two IPC handlers, one new control and their tests. No split, it is under 3 points

## Ticket #435, Product Requirements Document lane, 2026-12-30

### Open

None.

### Answered

- Where does #403 read its limit, and how does the queue hear about a raised one?
	- Answer (PRD agent, from #403's branch): not decided yet, #403 has no code. The PRD says what this ticket needs from it, and development checks both once #403 has merged
- What happens to the limit when Settings are reset?
	- Answer (PRD agent, from `feature-map.md`): it stays. Reset never changes the Rendering group either
- Can saving the limit change the rendering setting while rendering is forced off?
	- Answer (PRD agent, from `electron/launchSettings.ts`): only if the wrong value is merged. The PRD says to merge the saved value, not the one in use

## Ticket #435, Design lane, 2026-12-30

### Open

None.

### Answered

- Stepper, slider or plain number field?
	- Answer (design agent): the stepper Auto Run's poll setting already uses, 120px wide. The range is only 1 to 10, and the label still fits on one line at the narrowest panel
- Where does it go in the section?
	- Answer (design agent): in its own Agents group between Rendering and Appearance. It isn't a rendering setting, it has to stay when Rendering is hidden, and Reset appearance doesn't touch it
- Does a refused number show an error?
	- Answer (design agent): no. The field goes back to the saved number, as the poll setting does, and the hint gives the range

## Ticket #435, In Development lane, 2026-12-30

### Open

None.

### Answered

- Where does #403 read its limit, and how does the queue hear about a raised one?
	- Answer (development agent, from the merged code): `createStartQueue` takes a `limit()` function and read a fixed 3. It now reads the saved number, and a successful save calls the queue's `giveTurns`
- Which limit does the browser build use?
	- Answer (development agent): always 3. It runs its own queue and has no control for it, as the PRD says
- Does saving one setting write the other's default into the file?
	- Answer (development agent): no. Only the changed setting is written, so a later change of the default still reaches Macs that never set the limit

## Ticket #435, Merge Request Review lane, 2026-12-30

### Open

None.

### Answered

- Should Esc in the number field also close Settings?
	- Answer (review agent): no. A failed save was hidden when it did, so the first Esc leaves the field and the second closes Settings
- Should a save keep a copy of a settings file that isn't valid JSON?
	- Answer (review agent): no. Its settings already read as the defaults, and saving the rendering setting replaced such a file before this ticket too

## Ticket #433, Idea lane, 2026-12-30

### Open

None

### Answered

- Which screen is "the project dashboard"?
	- Answer (Idea agent, from the code): the projects list (`DashboardView.vue`). It is the only place with a Metrics button; the board's metrics are already in Settings
- Does the button stay as a shortcut?
	- Answer (Idea agent, from the title): no, it moves
- Where does Metrics sit in the Dashboard's Settings panel, which has no Board Settings group?
	- Answer (Idea agent, assumed): in its own Dashboard Settings group, above UI Settings
- Does Generate report show on the Dashboard?
	- Answer (Idea agent, assumed): no. It covers one project and stays on the board

## Ticket #433, Ticket Points lane, 2026-12-30

### Open

None

### Answered

- Does the ticket need splitting?
	- Answer (Ticket Points agent): no. It is 2 points, under the 3 that calls for a split

## Ticket #433, Product Requirements Document lane, 2026-12-30

### Open

None

### Answered

- Does the ticket need a PRD?
	- Answer (PRD agent): yes, `docs/prd/t433-metrics-in-dashboard-settings.md`
- How does the Settings panel tell the Dashboard from a board?
	- Answer (PRD agent, from the code): Metrics passed without any board slot means the Dashboard. The board always passes the others

## Ticket #433, Design lane, 2026-12-30

### Open

None

### Answered

- Does the board's table fit the smallest panel as it is?
	- Answer (Design agent, measured in the mock): no. It needs 452px and has 271px. The Dashboard gets a stacked layout under 460px
- Should the board get the narrow layout too?
	- Answer (Design agent, from the ticket): no. The ticket says the board looks as before, though it has the same sideways scroll
- Who replaces `Design/2.1-metrics-popover.png`?
	- Answer (Design agent): the In Development lane, with a capture of the built section. That folder records the app as built
- Why is Design 1 an HTML mock and not a Stitch screen?
	- Answer (Design agent): Stitch timed out and returned no screen

## Ticket #433, In Development lane, 2026-12-30

### Open

None.

### Answered

- Does the narrow layout keep its table roles for screen readers?
	- Answer (development agent, from Chrome's accessibility tree in the app): yes. Table, row, cell and header roles are all there, so no explicit `role`s were added. The two group headings and the repeated window names are hidden in the narrow layout
- Do totals with five digits fit the narrow layout?
	- Answer (development agent): not in the mock's 2.75rem columns, by 2px. The Year column is 3rem
- What happens to `Design/2.1-metrics-popover.png`?
	- Answer (development agent): replaced by `Design/screenshots/2.1-dashboard-metrics.png`, a capture of the built section

## Ticket #433, Merge Request Review lane, 2026-12-30

### Open

None.

### Answered

- Do the review or the app checks need a change to the feature?
	- Answer (review agent): no. Code review and security review had no findings. Only comments were removed from `MetricsPanel.vue`, with clearer names in their place

## Ticket #410, Idea lane, 2026-12-30

### Open

None

### Answered

- Which check tells the modal that a tab is still open?
	- Answer (Idea agent, from the code): `terminal:find-tab`. It matches titles the way Go to tab does and only reads. `terminal:tabs-alive` calls a tab gone once its agent exits, even if the tab is still open
- What does the button do in Warp, or when the terminal doesn't answer?
	- Answer (Idea agent, assumed): it stays active. Only a clear "not found" makes it inactive
- Does removing the label also remove other Go to tab errors, such as macOS refusing control of the terminal?
	- Answer (Idea agent, assumed): no. Only the "tab not found" label goes
- What does the hover text say in iTerm2, where a missing title can mean the agent renamed the tab?
	- Answer (Idea agent, assumed): it keeps today's iTerm2 wording, "Couldn't find that tab. It may be closed, or the agent renamed it."
- Is the tab checked only when the ticket opens?
	- Answer (Idea agent, assumed): also when the ticket or its run changes and when the app window regains focus, so a tab that was still opening doesn't leave the button inactive. No polling
- Do the Open Tab modals change too?
	- Answer (Idea agent, from the title): no, only the ticket modal

## Ticket #410, Ticket Points lane, 2026-12-30

### Open

None

### Answered

- Does the ticket need splitting?
	- Answer (Ticket Points agent): no. It is 1 point, and only 3 or higher gets a split check
- Can the tab check launch a terminal that isn't running?
	- Answer (Ticket Points agent, from the code): no. The script returns no tabs when the app isn't running, which counts as "not found"

## Ticket #410, Product Requirements Document lane, 2026-12-30

### Open

None

### Answered

- Does an inactive button turn active while a window-focus check runs?
	- Answer (PRD agent, assumed): no. It keeps its last state until the check answers. Only a new ticket or run starts active
- What if a click and a check overlap?
	- Answer (PRD agent, assumed): the newest wins, and any result for a previous ticket or run is ignored
- What does a click do when Warp isn't running?
	- Answer (PRD agent, from the code): Go to tab reports "not found", so the button becomes inactive. The next window-focus check can't answer for Warp, so it becomes active again

## Ticket #410, Design lane, 2026-12-30

### Open

None

### Answered

- What does the inactive button look like?
	- Answer (Design agent): the existing `aria-disabled` header style, 55% opacity and the `not-allowed` cursor, in every theme. It also loses its hover highlight, which needs one new CSS rule
- How is a click that finds no tab announced to screen readers?
	- Answer (Design agent): a visually hidden status line gets the hover text once, on that click only. Background checks announce nothing
- Does the button stay `disabled` while a click is pending, as today?
	- Answer (Design agent): no. It uses `aria-disabled` there too, because a real `disabled` can drop keyboard focus
- Why is Design 1 an HTML mock and not the Stitch screen?
	- Answer (Design agent): Stitch made a screen this time, but its colors, icon buttons and tooltip are not the app's. The mock uses the app's own CSS

## Ticket #410, In Development lane, 2026-12-30

### Open

None.

### Answered

- Is a run whose status changes, such as running to interrupted, a new run?
	- Answer (development agent): no. It starts a check, but the button keeps its state. A click that finds no tab marks the run as interrupted (#378), so a reset would flash the button active and clear the announcement
- Does returning to the app start a check while a click is still pending?
	- Answer (development agent): no. The click's own answer is newer and says the same thing

## Ticket #410, Merge Request Review lane, 2026-12-30

### Open

None.

### Answered

- Should the check run while the agent's tab is still opening?
	- Answer (review agent): no. The run is saved before its tab opens, so an early check would wrongly say the tab is closed. It runs once the launch is saved
- What makes a run a new run?
	- Answer (review agent, from the code): its `startedAt` and `sessionId`. `at` also changes when the same run ends

## Ticket #411, Idea lane, 2026-12-30

### Open

None

### Answered

- Does resizing one stacked lane change the others?
	- Answer (idea agent, default): only its neighbor across the dragged gap. The stack keeps filling the column
- Are heights shared with everyone on the board?
	- Answer (idea agent, from the code): no. Lane widths are a personal preference in `BoardPreferences`, so heights are too
- Are heights saved in pixels?
	- Answer (idea agent, default): no, as proportions, so they fit any window height

## Ticket #411, Ticket Points lane, 2026-12-30

### Open

None

### Answered

- How many points and tokens is #411?
	- Answer (points agent, from the code): 2 points, about 120,000 tokens
- Should it be split?
	- Answer (points agent): no. It is under 3 points, and saved heights and the handle don't work apart
- Which lane comes next, since the prompt names none?
	- Answer (points agent, from the board): Product Requirements Document, the Ticket Points lane's saved next lane

## Ticket #411, Product Requirements Document lane, 2026-12-30

### Open

None

### Answered

- What is the minimum lane height?
	- Answer (PRD agent, default): 120 px, or 160 px for the Release lane. Design may adjust it. It limits resizing only, so a short window can still squeeze lanes, as today
- What happens to a lane's height when it moves to another stack?
	- Answer (PRD agent, default): its weight moves with it
- What does the double-click reset do to the rest of the stack?
	- Answer (PRD agent, from the ticket): nothing. The pair splits its own combined height. Enter does the same from the keyboard

## Ticket #411, Design lane, 2026-12-30

### Open

None

### Answered

- Does the handle show anything on hover?
	- Answer (Design agent, from #297): only the row-resize cursor, with no tooltip, same as the width handle
- Do the 120 px and 160 px minimums hold up?
	- Answer (Design agent, measured in the mock): yes. Both fit the heading, any Release button and a one-line card
- What if a short window has already squeezed a lane below its minimum?
	- Answer (Design agent, default): it can grow but not shrink further, and nothing jumps when the drag starts
- Why is Design 1 an HTML mock and not a Stitch screen?
	- Answer (Design agent): Stitch timed out, as on earlier tickets

## Ticket #411, In Development lane, 2026-12-30

### Open

None

### Answered

- What happens to a resize still being saved when the next one starts?
	- Answer (dev agent, default): the new resize starts from the heights on screen, so neither is lost
- Do arrow keys with Cmd, Ctrl or Option held move the handle?
	- Answer (dev agent, default): no. macOS sends no key release while Cmd is held, so the resize would not save until focus moved

## Ticket #411, Merge Request Review lane, 2026-12-30

### Open

None

### Answered

- Can two overlapping resizes still lose one?
	- Answer (review agent): no. Review found that they could, and it is fixed here. Other board preferences saved at the same moment can still collide, which backlog ticket #377 covers

## Ticket #401, Idea lane, 2026-12-30

### Open

None

### Answered

- Which of the ticket's three options fixes the dirty checkout?
	- Answer (Idea agent, from the code): don't write the file until it has text. The app never writes prompt text to these files, and a missing file already reads as an empty one. Folder removal on delete comes too late, and a release check exception only hides the files
- Does the lane still get a saved path when no file is created?
	- Answer (Idea agent, assumed): yes. The field shows where to put the file, and a renamed lane keeps finding a file written under its old name
- Who owns a change to the release check, #401 or #424?
	- Answer (Idea agent): #424. #401 doesn't touch the release check
- Are the empty prompt files already committed in this repo removed?
	- Answer (Idea agent, assumed): no. They don't make main dirty

## Ticket #401, Ticket Points lane, 2026-12-30

### Open

None

### Answered

- How big is this ticket, and should it be split?
	- Answer (Ticket Points agent, from the code): 2 points, about 130,000 tokens. Under 3 points, so no split
- Can two lanes of one published workflow get the same prompt folder once empty folders are no longer created?
	- Answer (Ticket Points agent, from the code): yes, if both have the same folder name and no prompt text, because the folder on disk is what marks the name as taken. Added to the ticket's notes for development

## Ticket #401, Product Requirements Document lane, 2026-12-30

### Open

None

### Answered

- Is `lane:ensure-markdown-files` renamed now that it writes no files?
	- Answer (PRD agent): no. It would touch the bridge, web bridge, store and tests for no change in behavior
- Can updating a published workflow still empty a prompt file that has text?
	- Answer (PRD agent, from the code): yes, when the new version has no prompt. It creates no file, so it stays as it is

## Ticket #401, In Development lane, 2026-12-30

### Open

None

### Answered

- Was the change checked in the running app, as the PRD asks?
	- Answer (In Development agent): no, launching the test app was refused in this session. A handler test runs create, open settings, rename and delete on a real git project and expects a clean `git status --porcelain` after each step
- Where are the names reserved that keep two lanes from sharing a separate folder?
	- Answer (In Development agent): in a set kept for one write, compared without case. Without it the test with two same-named lanes and no prompts fails

## Ticket #401, Merge Request Review lane, 2026-12-30

### Open

None

### Answered

- May an agent launch the test app to check #401 in the running app, or will the user do that check?
	- Answer (user, relayed by the orchestrators): yes, the agent may, and may merge PR #416 if it works. Checked on a test copy: create, open settings, rename and delete each left `git status --porcelain` empty, and the default paths were shown
- Does the change add a security risk?
	- Answer (review agent, from the diff): no. Separate folder names still go through `laneFolderName`, and the scan directory checks are unchanged

## Ticket #436, Idea lane, 2026-12-30

### Open

None.

### Answered

- Can the app's session check tell that a headless agent is up?
	- Answer (idea agent, from the code): not as it is. `checkableSessionId` only accepts terminal runs, but `agent:sessions-alive` works for a headless session id
- Does "process found" mean a headless agent has finished starting?
	- Answer (idea agent, from the code): no. The app starts the process directly, so it is found almost at once. The PRD should hold the slot a little longer, and measure it
- Does a headless run's own retry take a new slot?
	- Answer (idea agent): no. Its first start took one, and retries are 30 seconds and 2 minutes apart
- Do lane scripts started by a headless Auto Run take a slot?
	- Answer (idea agent): the same as #403 decides for scripts in general

## Ticket #436, Ticket Points lane, 2026-12-30

### Open

None.

### Answered

- Does the 2-point estimate hold against the code?
	- Answer (points agent, from the code): yes, with about 150,000 tokens. `autoRunLaneHeadless` and `runTicketAgent` both change. It relies on #403's queue being usable for a launch with no tab, so point it again if that isn't so once #403 merges

## Ticket #436, PRD lane, 2026-12-30

### Open

None.

### Answered

- Can #403's queue start an agent that has no tab?
	- Answer (#403's PRD, section 9): yes, with no extra work. The window that queued the ticket launches it, and reports the launch when `ticket:run-agent` is sent. The 2 points stand
- Does a headless agent need a longer hold than #403's two checks 5 seconds apart?
	- Answer (PRD agent): not to begin with. One rule for every launch, and the check with 8 headless tickets shows whether 5 seconds is enough
- How is a headless ticket script known to be up?
	- Answer (PRD agent, from the code): the app reports its run id as running on two checks, or it has already finished
- How does a headless orchestrator tell a waiting ticket from a dead agent?
	- Answer (PRD agent, from the code): by the run's start time. Headless session names carry no session id, so an older run in the same lane has the same name

## Ticket #436, Design lane, 2026-12-30

### Open

None.

### Answered

- Does a waiting headless ticket need its own look?
	- Answer (Design agent): no. #403's block says all it needs to, and the limit is shared, so both kinds look the same
- Does a headless ticket that never started get "Launch failed" and Retry?
	- Answer (Design agent, from the code): no. Retry starts the lane's saved Auto Run settings, which may open a tab. It keeps today's ✕, and #403's banner names the reason
- Do headless notices say "agents" or "runs"?
	- Answer (Design agent): "headless runs", as they do today

## Ticket #436, In Development lane, 2026-12-30

### Open

None.

### Answered

- Are two checks 5 seconds apart enough for headless agents?
	- Answer (In Development agent, measured): yes on the 8-core Mac. 8 Claude Code agents with worktrees all started within 15 seconds, and the load went from 10.9 to a peak of 16.1. A second run with longer answers started all 8 within 28 seconds, but other agents had the load at 35 to 44 before it began, so its peak of 72 says little
- What happens to a run that is killed while its worktree is still being made?
	- Answer (In Development agent): it is not sent. Otherwise an agent would run on a ticket that shows as interrupted
- Can a headless orchestrator tell a waiting ticket with an older run from a finished one?
	- Answer (In Development agent, tested): yes. Given the app's prompt, Claude Haiku reported 5 waiting tickets that had older succeeded runs as "waiting to start"

## Ticket #436, Merge Request Review lane, 2026-12-30

### Open

None.

### Answered

- Is a run that loses its connection in the browser build one that never started?
	- Answer (review agent): no. It is saved as failed, keeps its session id for Resume, and shows the usual "Agent run on #N failed" message

## Ticket #441, Idea lane, 2026-12-30

### Open

None.

### Answered

- Is naming the lane enough to tell two start requests apart?
	- Answer (Idea agent, from `settleTicketWait`): no. It compares values, so a second request for the same lane would be lost with the first. Each request gets its own id
- Who clears the old refusal when a request is written with `sqlite3`?
	- Answer (Idea agent): the same `UPDATE` does, because a raw write skips the app's code. The server does it on the API. #442 puts that statement in the prompt
- Can a late refusal land on top of a newer request?
	- Answer (Idea agent): it must not. A refusal is saved only when no newer request is waiting, and a claim clears any earlier refusal
- Which ticket CLI gets the new option?
	- Answer (Idea agent): both, `scripts/lib/ticket-cli.mjs` for SQLite and `server/internal/cli/commands.go` for the API. The same suite runs against each

## Ticket #441, Ticket Points lane, 2026-12-30

### Open

None.

### Answered

- Is 3 points still right?
	- Answer (Ticket Points agent, from the recorded sessions of #392 and #435): no, 2 points and about 550,000 tokens. #392 took 39 minutes to build and 25 to review with its screens and start logic, and this ticket is its storage half
- Should it be split?
	- Answer (Ticket Points agent): no. It is under 3 points, and the two stores' schemas are checked against each other, so they change together

## Ticket #441, Product Requirements Document lane, 2026-12-30

### Open

None.

### Answered

- Does it need a PRD?
	- Answer (PRD agent): yes. Two stores, two CLIs and two later tickets (#418, #442) depend on the exact fields and rules. It is `docs/prd/t441-agent-start-request-storage.md`
- Does it need Design?
	- Answer (PRD agent): no, nothing is shown in the app. Goes to In Development
- Is the refusal plain text?
	- Answer (PRD agent): no. It is the claimed request plus a reason, so a reader can tell which request it answers and whether it is from an earlier lane
- Does moving a ticket clear its request or refusal?
	- Answer (PRD agent): no. Agents also move tickets with `sqlite3`, which skips the app's code, so readers compare the lane instead
- Does a cloned ticket keep the request?
	- Answer (PRD agent, from `cloneTicketOnBoard`): no. It copies every field it doesn't name, so the clone would carry a live request
- Can a version 12 Postgres database still upgrade?
	- Answer (PRD agent, from `requireCurrentVersion`): it must. The 12 to 13 step returns early today, so both steps have to run

## Ticket #441, In Development lane, 2026-12-30

### Open

None.

### Answered

- Did any name in the PRD change while building?
	- Answer (In Development agent): no. The fields, columns, CLI option and `sqlite3` statement are as written
- Where did the Postgres tests run?
	- Answer (In Development agent): in CI. Docker on this Mac answers every call with a 500 error

## Ticket #441, Merge Request Review lane, 2026-12-30

### Open

None.

### Answered

- Did the code review or the security review find anything?
	- Answer (Merge Request Review agent): no, neither did, so `docs/bugs.md` gets no entry and no new pattern
- Does it work in the running app?
	- Answer (Merge Request Review agent): yes, on a copy of the live database. It upgraded from 13 to 14, and of two claims at once one got the ticket. A late refusal was dropped, and a malformed value read as none
- Does the PR need a screenshot?
	- Answer (Merge Request Review agent): no, nothing is shown in the app

## Ticket #438, Idea lane, 2026-12-30

### Open

None.

### Answered

- Which values can the field hold?
	- Answer (Idea agent, from the Ticket Points lane prompt): 1, 2, 3, 5, 8, 13, or not set
- Do points also show on the card, in the New Ticket modal or as lane totals?
	- Answer (Idea agent, from the title): no. The ticket asks for the ticket modal only
- Are points already written in descriptions copied into the field?
	- Answer (Idea agent): no. Existing tickets start as not set

## Ticket #438, Ticket Points lane, 2026-12-30

### Open

None.

### Answered

- Can this 3-point ticket be split?
	- Answer (Ticket Points agent): no. A test ties the app's schema to the copy the Go server tests use, so both stores change together, and the rest is too small for its own ticket

## Ticket #438, Product Requirements Document lane, 2026-12-30

### Open

None.

### Answered

- Does the new column raise the schema version?
	- Answer (PRD agent, from the code): no. It is optional and older builds ignore it, and a higher version would make older checkouts refuse to write
- What happens to a value outside the scale that was written straight to the database?
	- Answer (PRD agent, from the ticket's decision): it reads as not set, and the app's next save of that ticket may clear it
- Does the field start visible for people with saved Ticket fields choices?
	- Answer (PRD agent, from the code): yes. Only fields listed as hidden by default start hidden

## Ticket #438, Design lane, 2026-12-30

### Open

None.

### Answered

- Where does the field go, and how wide is it?
	- Answer (Design agent): right after Assignee, full width. Every field in Details is full width, and a narrow one would look out of place
- Does it need a hint or the word "points" after each number?
	- Answer (Design agent): no. The label already says Story points
- Does it need new CSS?
	- Answer (Design agent, rendered in a static mock): no. The existing select styles work in light, dark and at the 280px minimum
- Why is Design 1 an HTML mock and not a Stitch screen?
	- Answer (Design agent): Stitch timed out, as on earlier tickets

## Ticket #438, In Development lane, 2026-12-30

### Open

None.

### Answered

- Should Ticket Points agents fill in the field themselves?
	- Answer (user, relayed by the Lead Orchestrator): yes. Both ticket CLIs got `--story-points`, and the new lane prompt line is in the PR. The saved prompt is unchanged
- Why did a value written from outside not show within 5 seconds?
	- Answer (In Development agent, measured in the running app): the app's outside-write refresh takes about 10 seconds. The title field behaves the same
- Does `pt` work on a database without the column?
	- Answer (In Development agent, from the code): its ticket writes fail until the updated app has opened the database once, as with earlier added columns. Nothing is written

## Ticket #438, Merge Request Review lane, 2026-12-30

### Open

None.

### Answered

- How do this ticket's column and #441's fit together, now that main is at schema version 14?
	- Answer (review agent, tested): version 14 stays, with both sets of columns. A version 14 database without `story_points` gets the column on open
- Do the review's findings show a new pattern for `docs/bugs.md`?
	- Answer (review agent): no
- What should `pt` do on a version 14 database that has no `story_points` yet?
	- Answer (review agent, from the code review): refuse it as an older schema and name the missing column. Before, every write failed with a raw SQLite error
