# PRD — Ticket #391: check the GitHub token before a release bumps and tags

## What we're building
A check that runs before a release changes anything. If the release can't publish, it stops there: no version bump, commit or tag. If a release still fails after its tag, it says in one line how to resume, and the next terminal release refuses to bump past it.

## Who it's for
Anyone releasing Phase999, from a terminal (`mise run release:minor`) or the app's Release dialog.

## Problem
`mise run release:minor` is `npm version minor && bun run release && git push --follow-tags`. The token check is in `bun run release`, after the bump, commit and tag. When it fails, local `main` diverges from origin and later releases and pulls are blocked. v0.17.0 is stuck this way now: local `main` is 1 ahead and 94 behind (2026-12-29).

The terminal check also reads only environment variables, so it finds no token on a Mac where `gh` is signed in. The dialog does fall back to `gh auth token`.

## How it should work

### Before the bump
A `preversion` script in `package.json`. npm runs it before changing anything, for patch, minor and major, from a terminal or the dialog. Checks, in this order:

| # | Check | On failure |
|---|---|---|
| 1 | The current version is not an unfinished release (tag exists locally or on origin, no published release) | Stop at once and print the resume line |
| 2 | On `main` and, after a fetch, level with `origin/main` | Say whether it is ahead, behind or diverged, by how many commits, and the fix |
| 3 | A token: `GITHUB_RELEASE_TOKEN`, `GH_TOKEN`, `GITHUB_TOKEN`, then `gh auth token` | "Run gh auth login, or set GITHUB_TOKEN" |
| 4 | The token can write to the repo in `build.publish` | Name where the token came from (never its value) and the access it needs |
| 5 | Notarization credentials | As today |

- Check 1 comes first because an unfinished release is always ahead of origin. Telling the user to push `main` would be the wrong advice
- Checks 2 to 5 are reported together, so one run shows everything to fix
- If origin or GitHub can't be reached, stop and say so. Never treat an unknown as a pass

### During the build
`bun run release` uses the same token lookup and passes the token on to the draft script and electron-builder. It does not check that `main` is level with origin: a resume is ahead by design.

### After a failure past the tag
The last line the release script prints:

> v0.17.0 is tagged but not published. To finish it, open Release… on the Release lane in the app.

It prints only when the tag exists. bun and mise add their own "exited with code 1" lines below it, which we can't remove from this repo.

### In the Release dialog
- **New blocker for a new batch:** local `main` has commits that are not on origin, with the count and the fix. Being only behind is not a blocker: the run pulls first
- **A resume is not blocked** by being ahead
- **If the pre-bump check stops a run**, the failure shows the reasons the check printed, not npm's last error line

## Decisions (PRD agent)
- **Prove write access with a git read, not a draft release.** `GET https://github.com/<owner>/<repo>.git/info/refs?service=git-receive-pack`, signed in as `x-access-token:<token>`, is the first request of any `git push`. It creates nothing. Tested 2026-12-29 with the `gh` token: 200 on `notTag/Phase999`, 403 on a repo it can't write to, 401 for an invalid token. `permissions.push` was rejected because it may show the user's role rather than the token's limits
- **The dialog lists unpushed commits as a blocker.** Otherwise the run passes every dialog check, then stops at the build step
- **Resuming stays in the dialog.** It already handles newer commits on `main` (#353). The terminal only points to it
- **A token variable that is set but doesn't work fails.** No silent fallback to `gh`: electron-builder would still pick up the variable

## Technical direction
1. Keep the checks in `scripts/check-release-env.mjs`, with a mode for the pre-bump run. Keep the `… aborted before building` header or update `credentialsProblem` in `electron/release.ts`, which reads the lines after it
2. One token lookup, shared by the pre-bump check, `bun run release` and `ensure-release-draft.mjs`. When the token comes from `gh`, pass it to child processes as `GH_TOKEN`
3. `release` in `package.json` becomes a small `scripts/release.mjs` that runs today's steps in order and prints the resume line on failure
4. Published means `GET /repos/<owner>/<repo>/releases/tags/v<version>` returns a release. That endpoint doesn't return drafts. Only a 404 means unpublished; any other error stops the check
5. Dialog blocker: fetch `main`, then count `origin/main..main`, in `checkNewBatch`
6. Never print the token, including inside error messages or a command line
7. Update README (Releasing, token fallback) and `feature-map.md` (3.13 Blockers and step 3; `bun run release` entries)

`mise.toml` is outside this repo and needs no change.

## Known limits
- The write check was not tested with a fine-grained token. Test one with read-only Contents access during development; expected result is 403
- If `git push --follow-tags` fails after a good build, the resume line does not print, since that step is in `mise.toml`. The next terminal release prints it, and the dialog pushes the tag itself
- `npm version --ignore-scripts` skips the check

## Out of scope
- Building in a separate worktree (#375)
- Letting an orchestrator start a release (#345)
- Repairing the stuck v0.17.0
- Resuming from the terminal

## Design
Needed. The Release dialog gets a new blocker and a changed failure message, both visible text.

For the Design lane: the wording of both, using the dialog's existing blocker and failure styles. No new controls or layout expected.

## Acceptance criteria
- [ ] With no token, a token that can't write, or `main` ahead, behind or diverged, `mise run release:minor` exits non-zero, names the problem and the fix, and leaves `package.json`, commits and tags unchanged
- [ ] With only `gh auth login` done, a terminal release passes the token check and can upload
- [ ] With a tagged, unpublished version, the terminal command does not bump and prints the resume line, not advice to push `main`
- [ ] A failure after the tag ends with the resume line as the release script's last output
- [ ] An unreachable origin or GitHub stops the release before the bump
- [ ] The dialog blocks a new batch when local `main` has unpushed commits, and still starts new batches and resumes otherwise
- [ ] When the pre-bump check stops a dialog run, the dialog shows the check's reasons
- [ ] The token never appears in output

## Testing
- `check-release-env.test.mjs`: each check passing and failing, token order, `gh` fallback, a bad variable not falling back, network failure
- One test with a temporary repo and local bare origin: a failing check during `npm version minor` leaves `package.json`, commits and tags unchanged
- `scripts/release.mjs`: resume line printed when tagged, not printed when untagged
- `release.test.ts`: new blocker when ahead or diverged, none when only behind, none on a resume, failure reasons shown
- Never run a real release or push a tag as a test
- Include #391 in test names and any test window's title, and close the window afterwards

## Branch
`t391-check-the-github`, worktree `/Users/nicktag/Code/Projects/Phase999/electron-app/.worktrees/t391`
