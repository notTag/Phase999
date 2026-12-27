# #334 — Rename Project999 to Phase999

## What
The app becomes **Phase999** everywhere, this time with a new bundle id. The first Phase999 launch copies the Project999 data over and leaves the old database read-only. Because auto-update cannot cross a bundle id change, one final Project999 release (the bridge) tells users to download Phase999 by hand.

Precedent: #302 (`docs/prd/t302-rename-to-project999.md`) did the last rename. Reuse its migration, fallbacks and checklist; this PRD lists only what differs.

## Who
- The app's user: one name everywhere, keeps every ticket, attachment and preference, gets told how to move over.
- Agents launched from the board: read and write the database at its new path.
- Developers: identifiers match the product name.

## Names
| Where | Old | New |
|---|---|---|
| `appId` | `com.projecttracker.desktop` | `com.nottag.phase999` (from the GitHub owner `notTag`) |
| Display, `productName`, `executableName`, `APP_NAME`, `<title>` | `Project999` | `Phase999` |
| Package | `project999` | `phase999` |
| Artifacts | `Project999-${version}-…` | `Phase999-${version}-${arch}-mac.${ext}`, `Phase999-${version}-${arch}.${ext}` |
| Types, bridge, service | `Project999State`, `Project999Bridge`, `isProject999State`, `window.project999`, `project999Api` | `Phase999State`, `Phase999Bridge`, `isPhase999State`, `window.phase999`, `phase999Api` |
| Env vars | `PROJECT999_*` | `PHASE999_*` |
| Data folder | `~/Library/Application Support/Project999/` | `~/Library/Application Support/Phase999/` |
| Database, snapshots, pre-WAL backup | `project999.sqlite`, `project999-<ts>.sqlite`, `project999.pre-wal-backup.sqlite` | `phase999.sqlite`, `phase999-<ts>.sqlite`, `phase999.pre-wal-backup.sqlite` |
| Warp configs, tab name | `project999_ticket_*`, `project999_launch_*`, `Project999 ticket` | `phase999_*`, `Phase999 ticket` |
| localStorage | `project999-theme`, `-open-in`, `-modal-widths`, `-ui-demo` | `phase999-*` |
| Temp dirs, User-Agent, entitlements comment, Apple Events usage string | `Project999` | `Phase999` |

### Keep as is
- Publish repo `notTag/ProjectTrackerElectronApp`, the local folder `~/Code/Projects/ProjectTracker/`, and paths derived from it.
- Quoted historical ticket titles, prompts and old PRDs. Migration code, env fallbacks and their tests keep the old names on purpose.

## Why the update will be rejected
`codesign -d -r- /Applications/Project999.app` (0.14.0) prints:

```
designated => identifier "com.projecttracker.desktop" and anchor apple generic and … certificate leaf[subject.OU] = RNHBB5G7H7
```

Squirrel.Mac (ShipIt) installs an update only if the new bundle satisfies the running app's designated requirement. A Phase999 bundle signs as `com.nottag.phase999`, so the check fails and the update is dropped. The test below confirms it; the plan assumes the rejection.

## How it works

### 1. Data migration (Phase999 side)
Retarget #302's `electron/userDataMigration.ts` + `electron/legacyNames.ts`: the legacy source becomes `Project999/project999.sqlite`, the target `Phase999/phase999.sqlite`. Same steps, same guarantees:
1. Refuse while another process has the old database open (`lsof`): "Quit Project999 and stop its agents first."
2. Copy the folder minus the database, `-wal`/`-shm`, `DevToolsActivePort` and caches; rename `project999*` snapshots and backup to `phase999*`.
3. `VACUUM INTO phase999.sqlite.partial`, rewrite the attachments root in `tickets.images_json` (absolute paths), check `integrity_check` and ticket counts, rename to `phase999.sqlite`.
4. Set `project999.sqlite` to `0444`. The old Project999 app, agents and notes that still name the old path get a loud read-only error instead of writes that vanish.
5. Unpackaged runs with only old data refuse to start (`PHASE999_USER_DATA` or launch the packaged app).

Drop the Project Tracker → Project999 leg: that migration already ran on every install (only one user). An install still on Project Tracker data would start empty; accepted.

### 2. Saved prompts
`src/shared/orchestrator.ts`: pin the Project999 quoted path as a second legacy literal next to the Project Tracker one, and swap all three to the live path at launch. Stored prompts are not rewritten (fingerprints).

### 3. Fallbacks for one release
- `appVariable` (both copies: `electron/legacyNames.ts`, `scripts/lib/live-data.mjs`): `PHASE999_*` first, then `PROJECT999_*`. Replace the `PROJECT_TRACKER_*` fallback (its one release is over).
- Live-folder guards (`electron/testInstance.ts`, `scripts/lib/isolated-app.mjs`, `evals/harness.ts`, `evals/static/lint.test.ts`) cover Project999 and Phase999.
- Copy `project999-*` localStorage keys to `phase999-*` once at renderer start.
- `set-ticket-version.mjs` / `isolated-app.mjs` use the new path, the old one only while the new one does not exist.

### 4. Things a new bundle id resets (release notes)
- **macOS permission prompts**: Automation (Apple Events to the terminal) and any Accessibility grants are keyed to the bundle id. Phase999 asks again on first hand-off.
- **API keys**: the `safeStorage` Keychain item is named after the app (`Phase999 Safe Storage`). Saved keys read as not set; re-enter them.
- **Dock / Login items**: Phase999 is a new app next to Project999; re-pin it.

### 5. Bridge release: Project999 0.14.1
A last build of the Project999 code with the old `appId`, so the installed 0.14.0 updates to it normally. Changes, on its own branch off the pre-rename `main`:
- **Stop update checks** (`startUpdateCheck` not called). Otherwise it keeps downloading every later Phase999 release and failing at install.
- **Notice at launch**: native dialog "Project999 is now Phase999. Auto-update can't move you over. Download Phase999 and open it once; it copies your data. Then you can delete Project999." Buttons: *Download Phase999* (`shell.openExternal` to the `v0.15.0` release page) and *Later*.
- **After migration**: if `~/Library/Application Support/Phase999/phase999.sqlite` exists, the dialog says the data has moved and the app quits after it instead of opening a read-only board.

### 6. Release order
1. Publish Phase999 **0.15.0** (rename branch) with `gh release edit v0.15.0 --draft=false --latest=false`. If it became latest, every installed 0.14.0 would download it and fail before the bridge exists.
2. Publish Project999 **0.14.1** (bridge) after it, marked latest, so installed Project999 apps update to the bridge and not to Phase999. Its link points at the `v0.15.0` tag, not `releases/latest`.
3. Phase999 apps see 0.14.1 as older and ignore it; the next Phase999 release becomes latest again.

## Test: auto-update across the rename
1. Static check (repeatable, no install): `codesign -v -R='<designated requirement above>' Phase999.app`. Expected: fails (`does not satisfy its designated Requirement`).
2. End to end, once, before publishing: install Project999 0.14.0 in a throwaway location, run it with `PROJECT999_USER_DATA` on a copy of the data, point it at a draft/staging feed holding the signed Phase999 0.15.0 build, let it download and quit. Expected: ShipIt log (`~/Library/Caches/com.projecttracker.desktop.ShipIt/ShipIt_stderr.log`) shows the requirement failure and Project999 stays installed.
3. If step 2 unexpectedly installs Phase999, drop the bridge's notice and keep only its update-check removal. Record the result in the PR either way.

## Release notes (Phase999 0.15.0 and bridge 0.14.1)
- Project999 is now **Phase999**, a separate app with a new bundle id. Auto-update can't carry it over: download Phase999 from the release page.
- Quit Project999 and let its agents finish before the first Phase999 launch; Phase999 copies your data on first open.
- macOS will ask again for permission to control your terminal (and Accessibility if used). Re-enter saved API keys.
- The old Project999 app and its data stay, read-only. Once Phase999 shows your tickets, you can delete Project999.app.
- Rollback: quit Phase999, `chmod u+w` the old database, reopen Project999. Changes made in Phase999 don't carry back.

## Suggested order
1. Migration retarget, legacy prompt path, env/guard/localStorage fallbacks, with tests.
2. `appId` + mechanical rename of code, scripts, config, evals; refresh snapshots; regenerate `bun.lock`.
3. Docs, `SwimlaneAgentPrompt/`, `Design/`, `README.md`, `feature-map.md`, `PRD.md`, `docs/dbQueryList.md` header.
4. Bridge branch (section 5), separate PR.
5. Update test (above), release in the order of section 6.

Use `PHASE999_USER_DATA` or `bun run test-app` for every dev run. Never migrate the real folder from this branch.

## Acceptance
- [ ] `appId` is `com.nottag.phase999`; `codesign -d -r-` on the packaged app shows it.
- [ ] Title bar, window, menu, About, dialogs, notices, Apple Events prompt, `index.html`, artifacts, README and Design docs read "Phase999".
- [ ] Every name in the table is in place; publish repo unchanged.
- [ ] Migration test with uncommitted WAL rows: all tickets arrive, attachments resolve under the new root, snapshots renamed, old database unchanged and `0444`.
- [ ] Second launch does nothing; leftover `.partial` recovers; failed run shows the dialog and opens no board; old app holding the database blocks migration.
- [ ] Unpackaged run with only old data and no override refuses to start.
- [ ] A saved prompt holding the Project999 (or Project Tracker) path launches with the Phase999 path.
- [ ] `PROJECT999_*` names still work; `PHASE999_*` wins when both are set.
- [ ] Guards refuse both live folders.
- [ ] `git grep -i project999` returns only the exceptions above; the PR lists them.
- [ ] `bun run typecheck`, `bun run test`, `bun run eval` pass.
- [ ] Packaged build against a data copy in a throwaway home: tickets and attachments show, a hand-off triggers the Automation prompt and reaches the terminal.
- [ ] Update test recorded; bridge 0.14.1 shows the notice, never checks for updates, and quits after the notice once Phase999 data exists.

## Follow-up after release
- Update the database path in `~/.claude/CLAUDE.md`, agent memory and any scripts outside the repo (user approves). Until then, agents following them hit the read-only error.
- Next Phase999 release: remove the env, localStorage and script fallbacks. Keep the migration and legacy prompt paths.

## Out of scope
- Renaming the repo folder or GitHub repo.
- App icon.
- Migrating straight from Project Tracker data.

## Design
Needed, small. Everything else is text replacement; the bridge's launch dialog (section 5) is new UI. Design settles:
- Copy, button labels, default and cancel button for state A: data not moved yet (*Download Phase999* / *Later*).
- The same for state B: Phase999 data exists, the app quits after the dialog.
- Keep it a native `dialog.showMessageBox`, matching the existing database-error dialog. No custom window.

## Open questions
None. `appId` defaults to `com.nottag.phase999`; change it before 0.15.0 ships if another reverse-DNS id is preferred — it can't change cheaply afterwards.

## Work location
- Branch: `t334-name-change-project999`
- Worktree: `.worktrees/t334`
