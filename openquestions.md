# Open Questions

## #325 Persona Workflows (2026-12-27, session 8eb26574)
1. Live Workflow Store "Development Company" holds the old Verification (QA Engineer) prompt; the repo now says to tick acceptance criteria last, so a Full auto ticket can't jump to Release mid-QA. Republish needs the live app's IPC (it has no CDP port): delete the store entry, relaunch Project999 with `--remote-debugging-port=<port>`, then run `docs/persona-workflows/publish.mjs` on a scratch board per its README. OK to restart the app and republish, or will you do it?

## #333 PR #367 Merge Request Review (2026-12-27, session a23f1350)
1. `.worktrees/t333` (branch `t333-add-a-use`, PR #360 already merged) holds unpushed commit dadb022: the 0.15.0 release notes "If text looks scrambled" section. It isn't on main, and after #367 it should also say the checkbox is hidden while an override is active. Open a PR for it, or drop it?
2. Should `PHASE999_DISABLE_GPU=false` also hide the setting? Today only `1` does (checked in the running app). The orchestrator has already asked this.
3. No lane is named "In Dev Env". The ticket went to `in-dev` ("Release"), as #325 did. Is that the right lane?
