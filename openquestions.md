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
