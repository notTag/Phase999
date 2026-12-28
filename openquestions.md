# Open Questions

## Lead orchestrator, 2026-12-27

### Open

1. When should the board switch to Phase999?
	- Project999 is on the 0.14.1 bridge and shows the "now Phase999" notice at each launch
	- All agents must stop first: the copy makes the old database read-only

### Answered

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
