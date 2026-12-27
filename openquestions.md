# Open Questions

## #325 Persona Workflows (2026-12-27, session 8eb26574)
1. Live Workflow Store "Development Company" holds the old Verification (QA Engineer) prompt; the repo now says to tick acceptance criteria last, so a Full auto ticket can't jump to Release mid-QA. Republish needs the live app's IPC (it has no CDP port): delete the store entry, relaunch Project999 with `--remote-debugging-port=<port>`, then run `docs/persona-workflows/publish.mjs` on a scratch board per its README. OK to restart the app and republish, or will you do it?

## #333 PR #367 Merge Request Review (2026-12-27, session a23f1350)
1. Closed: the release-notes section from dadb022 goes to main in a docs-only PR. The published v0.15.0 GitHub release already has it.
2. Closed: `PHASE999_DISABLE_GPU=false` keeps the setting showing. Only `1` hides it.
3. Closed: `in-dev` is this board's "Release" lane, the stand-in for "In Dev Env".
