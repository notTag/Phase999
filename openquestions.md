# Open Questions

## Lead orchestrator, 2026-12-27

### Open

1. #367: start its Design agent from the app? (Design orchestrator, 2026-12-28)
	- The app missed its move from PRD to Design at 19:09 UTC, so no Design agent started and it won't retry by itself
	- The "running" status is left over from the PRD run. Nothing from PRD needs redoing
2. #366: include it in the next release? (Release orchestrator, 2026-12-28)
	- Its words: "#366 is in the Release lane with PR #382 merged, but the app started no Release run for it, so the launch query skips it. Stamp it with this release's version and move it to Done with the others?"
	- Recommended: yes. Its code is on `origin/main`, so it ships in that release either way
	- Same for #354, #363 and #365: in Release, merged, but no Release run started. One answer covers all four

### Answered

- #364: which lane should it move to now that PR #378 is merged?
	- Answer (user): the lead's call. Release, like the other merged tickets
- #362: may its PRD agent write to the ticket database?
	- Answer (user): yes. Add the PRD and Design sections and move it to Design
- Commit the lead's `openquestions.md` edits in the main checkout?
	- Answer (user): yes. Commit, merge `origin/main` and push; the Release orchestrator then releases
- #354: may its review agent read `feature-map.md` and `docs/bugs.md`?
	- Answer (user, in its tab): yes. PR #381 merged and the ticket moved to Release
- May a lane orchestrator file a backlog ticket for the Terminal tab bug?
	- Answer: not needed. #363's review agent filed it as #376
- #355: answer the prompt in its Merge Request Review tab?
	- Answer: nothing needed. Its agent went on and merges PR #384 once CI passes
- When should the board switch to Phase999?
	- Answer: already done, 2026-12-27 19:10 local. The old Project999 database is read-only since then, and the board runs from the Phase999 one
- #367: start an Idea agent for it now?
	- Answer: started. The Idea orchestrator reports it running
- #362: which key toggles single tickets, Command or Control?
	- Answer (user, via the Idea agent): Command-click toggles single tickets, Control-click keeps opening the ticket menu
- #366: answer the prompt in its In Development tab?
	- Answer: cleared. The agent went on, opened PR #382 and moved to Merge Request Review
- Which of the two Merge Request Review orchestrators should stay?
	- Answer (the newer one, fa1b95): the older one (a9b0e1). The newer one said it is a duplicate and is ending its session
- #364: start a Merge Request Review agent for PR #378?
	- Answer: not needed. PR #378 merged 2026-12-28 17:17 UTC from the user's account
- #327 merged (PR #371): which lane is "In Dev Env"?
	- Answer (Merge Request Review orchestrator, from board settings): `in-dev` ("Release"), Merge Request Review's Next Lane; #325, #333, #335 went there too. Moved. User told about Design Match Review / Merge into Main to redirect if meant
- Start review agents for #327, #328 and #330?
	- Answer: the lead started them from the app (filtered Auto Run per ticket)
- #333: delete the local branch `t333-add-a-use`?
	- Answer: yes. Content verified on main; the lead removed `.worktrees/t333` and the branch

- Uncommitted changes in the main checkout: what are they?
	- Answer: commit the 3 edited files, delete the 2 old FEATURES notes and `SwimlaneAgentPrompt/Human-Spot-Check/`. Done in PR #365
- #333: show or lock the hardware acceleration checkbox when GPU is forced off?
	- Answer: hide it. PR #367. Only `PHASE999_DISABLE_GPU=1` hides it; `false` does nothing
- #322/#327: how should the hover highlight look?
	- Answer: highlight only the workflow name, up to the buttons, without the star and without the buttons. Sent to #327's agent
- #318–#322: tag them 0.15.0 by hand?
	- Answer: no, use the Release button. It moved them to Done, stamped 0.15.0
- 0.14.1 bridge: was it published?
	- Answer: published and marked Latest, 23:25 UTC
- #334: run the packaged-app hand-off test?
	- Answer: yes. Passed on an isolated copy of the data
- #325: start a Merge Request Review agent, and republish the store workflow?
	- Answer: yes to both. Merged as PR #366; republish done
- #327, #328, #330: start Design agents, then move them to In Development?
	- Answer: yes. Done
- #330: give the ticket filter box the custom right-click menu?
	- Answer: yes
- Lane Full auto didn't start agents: is it a bug?
	- Answer: investigated. By design since #315. Filed #346 (label/behavior), #347 (possible creation-default bug)
- Let the Release orchestrator start a release itself?
	- Answer: filed #345
- Can the lead orchestrator file tickets?
	- Answer: yes. Filed #345–#348
- #328 moved back to In Development by itself
	- Answer: lines up with the app restart; filed #348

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

## Ticket #379, Idea lane, 2026-12-28

### Open

None

### Answered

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
