# Open Questions

## #325 Persona Workflows (2026-12-27, session 8eb26574)
1. Live Workflow Store "Development Company" holds the old Verification (QA Engineer) prompt; the repo now says to tick acceptance criteria last, so a Full auto ticket can't jump to Release mid-QA. Republish needs the live app's IPC (it has no CDP port): delete the store entry, relaunch Project999 with `--remote-debugging-port=<port>`, then run `docs/persona-workflows/publish.mjs` on a scratch board per its README. OK to restart the app and republish, or will you do it?
2. Post-merge move went to lane id `in-dev` (shown as "Release"); this board has no "In Dev Env" lane. Correct lane?
