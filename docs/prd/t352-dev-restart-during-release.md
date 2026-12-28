# PRD — Ticket #352: the dev app must survive its own release

## What we're building
`bun run dev` stops restarting Electron while that app is running a release. It picks up any main-process changes once the release has succeeded.

## Who it's for
Anyone releasing Phase999 from the dev app in the main checkout. Packaged app users are not affected: that app does not run from the repo's `out/`.

## Problem
The dev watcher and the release share one checkout and one `out/`.
1. The release runs `npm version minor`, which edits `package.json`.
2. `tsc --watch` recompiles, and `scripts/dev-electron.mjs` restarts Electron on every clean compile.
3. Quitting Electron also stops the release (`will-quit` in `electron/main.ts`).
4. The release's `bun run build --force` has already deleted `out/`, so the new Electron finds no `main.js` and shows the crash dialog.

The release is left half done: version bumped and tagged locally, nothing published.

## How it should work

| Situation | Behaviour |
|---|---|
| Clean compile, no release running, output complete | Restart Electron, as today |
| Clean compile while a release runs | No restart. Log once that restarts are on hold |
| Release succeeded, main-process output differs from what the app launched with | Restart once |
| Release succeeded, output is the same (only the version changed) | No restart |
| Release failed | No restart, so the error stays on screen. If `out/` was wiped, the watcher writes it again without a restart. A compile the release triggered is ignored; the next save restarts as usual |
| Restart due, but `out/main/electron/main.js` is missing or `out/` was wiped by a failed build | Do not launch Electron. Restart the `tsc` watcher, which writes everything again, then restart Electron on its first clean compile |
| User quits the app during a release | As today: the release is stopped |

"Running" covers the whole release, from preflight to confirm. It must include preflight, because `git pull --ff-only` there can bring in main-process changes.

## Technical direction
1. **Tell the dev script about the release.** Spawn Electron with an extra `'ipc'` stdio channel. In `registerReleaseIpc` (`electron/main.ts`), `onProgress` also calls `process.send?.({ releaseStatus: run.status })`. `process.send` is undefined in the packaged app, so nothing changes there.
   - `onProgress` first fires when preflight starts, before the pull, and last fires with `released` or `failed`. No change to `electron/release.ts` is needed.
   - It fires on every output line, so act only when the status changes.
   - Checked on 2026-12-28 with this repo's Electron: a message sent from the main process reached the parent, and the app still quit with code 0.
   - Reset the status to "not running" each time Electron launches.
2. **Decide in one pure, exported function** in `scripts/dev-electron.mjs`, next to `compileSucceeded`. Inputs: the event (clean compile or release ended), release status, whether the output is complete, whether it changed. Output: restart Electron, restart the watcher, or do nothing.
3. **Detect changed output by content, not modified time**, since the release build rewrites every file. At launch, store a hash per `.js`/`.cjs` file in `out/main`. After a successful release, restart if any file there now is new or has a different hash. Ignore files that disappeared: the clean build removes stale leftovers. `filesUnder` in `scripts/build.mjs` can list the files.
4. **Detect a partial `out/`.** If a release fails and `main.js` is missing, restart the watcher straight away. If `main.js` is missing when a compile starts, restart the watcher after it, even if `main.js` exists by then. `tsc --watch` writes only changed files, so saving `main.ts` alone would bring back `main.js` without its imports.
5. **Check `main.js` again right before each launch**, since the file can disappear between the kill and the launch. A deliberate watcher restart must not go through the `tsc` exit handler that shuts everything down.

## Decisions
- **Hold restarts, rather than build in a separate worktree.** The worktree isolates `out/` fully but changes how every release runs, for a problem only the dev app has.
- **Do not block Release in the dev app.** It is a flow in use.
- **Do not just ignore `package.json`.** The preflight pull can also trigger a restart.
- **No restart after a failed release.** The run lives only in memory, so a restart would erase the error.
- **No design needed.** No screen changes; the only new output is terminal log lines.

## Out of scope
- Keeping a release running after the user quits the app
- Releases or builds started from a terminal while the dev app is open. The missing `main.js` check still prevents the crash dialog
- Saving release history across restarts

## Acceptance criteria
- [ ] A release started from the `bun run dev` app reaches its last step without the app restarting or closing
- [ ] The same holds when the preflight pull brings in main-process changes, and the app restarts once after the release succeeds
- [ ] A release that changes only the version causes no restart
- [ ] After a failed release the app stays open with the error visible
- [ ] After a failed build wiped `out/`, saving a main-process file brings the app back without the crash dialog
- [ ] Saving a main-process file outside a release still restarts the app
- [ ] Electron is never launched while `out/main/electron/main.js` is missing
- [ ] The packaged app behaves as before

## Testing
- Unit tests in `scripts/dev-electron.test.mjs`: one per row of the behaviour table, except the user quitting
- Manual check without publishing: run a scratch copy of the repo with separate app data, and a stand-in for the release that sends the `running` status, bumps the version, runs `bun run build --force`, then sends `released` or `failed`. Include #352 in the test window's title, and close it afterwards
- Do not run a real release as a test: it publishes

## Before merging
`v0.16.0` is committed and tagged on the local `main` only (checked 2026-12-28); origin has neither, and GitHub has no v0.16.0 release. Merging this fix, or any other PR, before v0.16.0 is published makes the app refuse to resume it and ask for the tag to be sorted out by hand. Check this at merge time.

## Branch
`t352-bug-app-crashed`, worktree `.worktrees/t352`
