# PRD — Ticket #353: a pending release survives merges onto main

## What we're building
Resuming an unpublished release works by itself after newer pull requests merge. Agents stop asking whether they may merge.

## Who it's for
- The person who starts releases from the Release dialog
- Agents in the lanes that merge pull requests

## Problem
A release bumps and tags on the local `main`, and `mise run release:minor` pushes only after the build. If that stops halfway and a PR merges on GitHub:
- `releasePositionOf` returns `needs-person`, and the user must sort out the tag by hand
- Local `main` and `origin/main` have diverged, so `git pull --ff-only` in preflight fails and `main` can't be pushed

## How it should work
Applies to a version that is tagged locally, unpublished, and has newer commits on local or origin `main`.

| Case | On resume | Tickets that ship |
|---|---|---|
| A. No complete draft, tag not on origin | Merge `origin/main`, check the feature map, delete this version's drafts, move the tag to `main`, build, publish | Every ready ticket in the lane |
| B. Complete draft | Merge `origin/main`, keep the tag, push, publish. No build | Only tickets whose merge commit is in the tag |
| C. Tag on origin, no complete draft | Ask the user, as today | None |
| D. Merging `origin/main` conflicts (A or B) | Abort the merge, stop in preflight, name the files | None |

B applies whether or not the tag is on origin. With no newer commits, resume works as today. A new batch keeps `--ff-only`.

## Technical direction
All in `electron/release.ts` and `src/shared/release.ts`.
1. **Position.** `readRepoFacts` also reads whether the tag is on origin and whether a complete draft exists. `releasePositionOf` returns `resume` for A and B, `needs-person` for C.
2. **`movesTag` on `ReleasePlan`**, true only for A. The dialog, `buildAndTag` and `isSameRelease` read it. Preflight's "as confirmed" test compares it too, so a merge that lands after the check and changes the case asks for a new check.
3. **Steps already done.** For A only `preflight`, so the feature map check runs for the newly included tickets. For B through `build`, as today.
4. **Tickets.** For A skip `keepOnlyTagged`, as a new batch does.
5. **Preflight on resume.** Replace the pull with `git fetch origin main` and `git merge --no-edit origin/main`. On conflict, list files with `git diff --name-only --diff-filter=U`, then `git merge --abort`. If the merge fails without starting (nothing to abort), show git's own message.
6. **Move the tag** at the start of the build step, after the feature map check, in this order:
   1. Read origin again. If the tag is there, stop
   2. Delete every draft for this tag. Never touch published releases or other versions
   3. `git tag -f -a v<version> -m <version> main`. It must be annotated: `--follow-tags` skips lightweight tags
   4. `bun run release`
   Stopping between any two of these leaves case A again, so a second resume is safe.
7. **Push.** `confirmTagOnOrigin` skips the push when the tag is already on origin, which would leave B's merge commit local. Push `main` with `--follow-tags` whenever origin lacks the tag or local `main`.
8. **A PR merged during the build** makes the push fail after the draft is complete. The next resume is case B. No extra code.

## Confirmation screen
Existing dialog, new wording only; Design settles the final copy. It must say:
- A: the version is rebuilt from the current `main` and the tag moves
- B: the installers are already built, and newer merges wait for the next version
- C: the tag is on origin and has no complete draft, so it can't be moved. Today's text suggests deleting the tag; check that it still fits
- D: which files conflict, and that `main` and the tag are unchanged. Shown as a stopped run, since the check is read-only

Tickets that ship and stay are already listed; A and B fill those lists as in the table. Text lives in `releaseCheckSummary`, `buildStepDetail` and `movedOnProblem`.

## Agent prompts
- `SwimlaneAgentPrompt/Merge-Request/AgentPrompt.md`, Merge section, and the same lane's `agent_prompt` in the database (`in-pr`): "A pending release never holds up a merge. Don't ask. Never move, delete or push its tag."
- `SwimlaneAgentPrompt/In-Dev-Env/AgentOrchestratorPrompt.md`, Release step 1: `git pull --ff-only` fails on a diverged `main`. Use `git pull --no-rebase --no-edit`, and on conflict abort and report it
- `Review` and `Merge into Main` have empty prompts and don't merge today, so they need no change
- Add only these lines: the database and file copies have drifted. Update the prompt eval snapshots in `evals/static`

## Decisions
- **Merge, not rebase.** Rebasing rewrites the tagged bump commit, so in case B the published tag would not be on `main`.
- **Delete the leftover draft before rebuilding: yes.** `ensure-release-draft.mjs` reuses it. If the rebuild then stops partway, old and new installers together can look like a complete draft, and case B would publish the mix.
- **Two drafts that both look complete** count as no complete draft, as today. In case A both are deleted and rebuilt.
- **No "release pending" state.**

## Acceptance criteria
- [ ] After a PR merges onto a bumped, unpublished release, resuming needs no manual git work
- [ ] A: tag and build are from the new `main`, and tickets merged since the bump ship
- [ ] A: a ticket without a feature map entry stops the run before the tag moves or a draft is deleted
- [ ] A: a leftover incomplete draft is gone before the build starts
- [ ] B: the published tag is the commit the installers were built from, nothing is rebuilt, and later tickets stay in the Release lane
- [ ] B: `origin/main` contains the merge afterwards, even if the tag was already on origin
- [ ] A tag on origin is never moved
- [ ] D: `main` and the tag are as they were, no merge is in progress, and the files are named
- [ ] The confirmation screen says which case applies
- [ ] The prompts above state the rule

## Testing
`electron/release.test.ts` already runs real git against a bare origin with a second clone.
- One test per case, with `main` and `origin/main` diverged, plus A and B with the newer commits already in local `main`
- A: drafts of other versions survive; a tag that reaches origin after the check stops the run
- `movesTag` changing between check and start asks for a new check
- Update `needs a person when an unpublished tag has newer commits`: it becomes case A. Keep `stops before the bump when main cannot fast-forward`
- Summary and step text per case; `isSameRelease` with a different `movesTag`
- Never run a real release as a test: it publishes. Put #353 in the title of any test window and close it afterwards

Update `feature-map.md` section 3.13 (step 1 and Resume).

## Out of scope
- A bump commit with no tag (stays a manual fix)
- Publishing without the user confirming
- Local `main` changing in the main checkout while a build runs. This risk exists today; a build in its own worktree would remove it

## Not checked
`ReleaseDialog.vue` was not read in this lane, so confirm it shows the summary text without changes.

## Branch
`t353-a-pending-release`, worktree `/Users/nicktag/Code/Projects/Phase999/electron-app/.worktrees/t353`

## Open questions
None
