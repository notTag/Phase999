# PRD — Ticket #425: Review and apply a lane prompt change that a pull request proposes

## What we're building
A pull request can carry a proposed change to a lane's saved prompt, as a markdown file in the repo. Once merged, that lane's settings show "Prompt change proposed by #N" with a line-by-line diff. The user accepts all of it, accepts some changes, or dismisses it.

## Who it's for
Anyone running agents on a board whose pull requests sometimes need a saved lane prompt to change.

## Problem
Saved prompts live in the database and belong to the user, so a pull request can't change them. Today each change waits as an open question until the user compares two texts by hand and runs SQL. Replacing the whole text can delete the user's own lines.

## How it should work

### The proposal file
`docs/prompt-proposals/t<N>-<slug>.md`, one file per lane and prompt. A pull request can add several.

````markdown
---
ticket: 342
lane: in-pr
prompt: agent
---
Why: the lane now works on the API backend, which has no SQL.

```diff
@@
-old line
+new line
@@
 unchanged line that places the addition
+added line
```
````

- `ticket` is a number, `lane` is a lane id, `prompt` is `agent` or `orchestrator`. All three are required
- Text between the header and the diff is the reason. It is optional and shown as plain text
- The file has exactly one `diff` block. Each `@@` starts a **change**. Anything after `@@` on that line, and anything in the block before the first `@@`, is ignored, so `git diff --no-index` output can be pasted in
- Lines start with a space (unchanged), `-` or `+`. A fully empty line counts as an empty unchanged line
- **Old text** = unchanged and removed lines. **New text** = unchanged and added lines. Both must be non-empty, so a pure addition or removal needs an unchanged line next to it

### When it is read
- When a lane's settings open, and when stepping to another lane. Only the project's default branch as last fetched is read. No network call, so it works offline
- A merge made elsewhere shows after the next fetch or pull. Worktree launches already fetch
- No git, no default branch or no folder: nothing shows and nothing fails

### State of each change
Compared with the text now in the prompt box, whole lines, exact match. First match wins.

| # | Prompt has | State |
|---|---|---|
| 1 | The new text, when the new text contains the old text | Applied |
| 2 | The old text exactly once | Can be accepted |
| 3 | The new text, and not the old text | Applied |
| 4 | Anything else | Outdated: "Written for an older version of this prompt". Can't be accepted, its new text can be copied |

Row 1 comes first because an accepted addition still contains its old lines, and would otherwise be offered again. An outdated change says whether its old lines are missing or appear more than once.

### Actions

| Action | Result |
|---|---|
| Accept a change | Its old text is replaced with its new text. Everything else stays as it was |
| Accept all | Accepts every change that can be accepted, top to bottom, checking each against the result so far. Outdated ones stay listed |
| Dismiss | Hides the whole proposal on this board, without touching the prompt. Changes already accepted stay |
| Show dismissed | Brings dismissed proposals of this lane back |
| Cancel in the lane settings | Undoes accepts like any other edit. The changes can then be accepted again. Dismissals stay |

- Every change applied: the proposal no longer shows
- The state is worked out again at the click. If the change no longer fits, nothing is written and it turns outdated
- Unsaved typing in the prompt box is part of the text that is matched, and is saved with the accept
- **Lane on the app default prompt:** the diff compares with the app default, and a note says before the click that accepting gives this lane its own copy, which stops following the app default
- **Locked workflow:** the diff can be read and its text copied. Accept is disabled with the usual lock reason. Dismiss still works, since it isn't a workflow edit
- A proposal shows even when its prompt field is hidden, or the lane runs a script or nothing
- Two proposals for one prompt are listed by ticket number. Accepting one re-checks the other

### Files that can't be used
Every lane's settings show one collapsed line, "N proposal files can't be used", listing file name and reason. Each can be dismissed. Good proposals still work. Reasons:
- Header missing or wrong, no diff block, a line with no valid prefix, or a change with empty old or new text
- A lane the active workflow doesn't have
- Over 256 KB
- Hidden characters that could conceal an instruction: control characters other than tab and line breaks, zero-width spaces, text direction overrides and Unicode tag characters. Emoji stay allowed

## Technical direction
1. **Pure logic**, `src/shared/promptProposals.ts`: parse a file, state of each change, accept one, accept all, and "is this proposal waiting" (any change not applied, and not dismissed). #440 reuses the last one, so keep it free of Vue and Electron. No diff package: the file is already a diff.
2. **Main process**, `electron/promptProposals.ts`: `git ls-tree -l <ref> docs/prompt-proposals/`, then `git show <ref>:./<path>` through `runGit`. Take only `.md` files directly in the folder. Return path, blob id, and text or the size error. Both commands resolve from the project path, so a project inside a larger repo works. Test that.
3. **Default branch:** split the part of `freshMainRef` (`electron/ticketWorktree.ts`) after the fetch into its own function and use it from both. Without an origin, use local `main`.
4. **IPC:** `lane:prompt-proposals` with `{ projectPath }`, guarded by `assertScannedProjectPath` like `lane:prompt-folder-status`. Add it to `preload.cts`, `bridgeApi.ts`, `phase999Api.ts`, `webBridge.ts` and the channel list in `ipcHandlers.test.ts`. It is read-only.
5. **Accept** in `LaneSettingsModal.vue`: build the new text from `laneTextDraft[kind]` and pass it to the existing `saveRulesPrompt(lane, kind, text)`. That gives saving, Cancel, the lock, both backends and the "own prompt or app default" choice. Don't write a second save path.
6. **Dismissals:** `dismissedPromptProposals?: string[]` in `BoardPreferences`, each `<path>@<blob id>`. A changed file has a new blob id, so it shows again. Preferences are per user and already saved on both backends, so no schema change. On each save, drop entries for files that no longer exist.
7. **UI:** its own component next to `LaneSettingsModal.vue`, which is already large.
8. **Docs:** `feature-map.md`, including its rule that lane prompt text belongs to the user: agents now propose a change with a file. Describe the file format there.

### Watch out for
- **Merge `main` first.** The branch is behind, and `main` changed `ticketWorktree.ts` and `preferences.ts`.
- **`String.replace` reads `$` in the new text as a pattern.** Prompts contain `$VERSION` and `'\''`. Splice line arrays instead.
- **Match whole lines.** A substring search could hit the middle of a longer line.
- **Line endings:** read `\r\n` in the file as `\n`. Don't rewrite line endings elsewhere in the prompt.
- **`runGit` trims the end of its output.** Harmless after the closing fence, but don't reuse it for raw text comparisons.
- **Never use `v-html`.** `{{tokens}}` are shown as written, not filled in.

## The two waiting changes
Compared with the live database on 2026-12-30: neither is applied. Compare again when writing the files.
- `t342-…`: lane `in-pr`, agent. One change: the `SELECT agent_run_json …` line becomes "Read the ticket's agent run from the ticket tracker …", from `SwimlaneAgentPrompt/Merge-Request/AgentPrompt.md`. Leave the other differences out
- `t390-…`: lane `in-dev`, orchestrator, from `docs/prd/t390-release-lane-prompt.md`. The saved prompt's two "Self Improvement:" prefixes are not in any version of the #390 file, so they are the user's own. Leave them alone
- The app reads the default branch, so these show in the user's app only after this pull request merges and a version with the feature runs. Before that, test them in a scratch repo with a test instance and a copy of the saved prompts. Don't write to the live prompts

## Acceptance criteria
The ticket's list stands. In addition:
- [ ] An accepted addition is shown as applied, not offered a second time
- [ ] New text containing `$&` or `$1` is saved as written
- [ ] Unsaved typing in the same prompt survives an accept
- [ ] Accepting on a lane that follows the app default warns first, then gives only that lane its own prompt
- [ ] A dismissal survives a restart, and a changed file shows again
- [ ] Dismissed proposals can be brought back
- [ ] A file with hidden characters is reported and can't be accepted
- [ ] A project with no git, no origin, or no proposals folder shows no error
- [ ] A project in a subfolder of its repo reads its own proposals folder
- [ ] Tests cover each row of the state table

## Out of scope
As listed on the ticket, plus:
- Editing a proposal before accepting it. Accept, then edit the prompt
- Dismissing a single change
- Fetching from the remote when the settings open
- Making `sync.eval.test.ts` pass: the saved review prompt differs from its repo file in more than the #342 line

## Decisions
All by the PRD agent, from the code:
- **Folder is `docs/prompt-proposals/`:** folders in `SwimlaneAgentPrompt/` are named after lanes, so a lane could collide with it.
- **Dismissals live in board preferences:** per user, on both backends, with no schema change.
- **A dismissed proposal can be brought back:** otherwise one wrong click loses it.
- **The app never deletes proposal files.** An applied one shows nothing, and other people's boards may still need it. Any later pull request may delete it.
- **No fetch on open:** it would slow every opening of the settings, and launches and merges already update the branch.
- **Hidden characters are refused:** the user approves what they can see, and the text goes to agents.

## Design
Needed: the diff, its accept and dismiss controls and the unusable files line are new UI. For the Design lane:
- Where the proposal sits in the lane settings, given that its prompt field may be hidden
- Removed and added lines marked by more than color
- Each state: can be accepted, applied next to unapplied ones, outdated (missing or repeated), locked, app default note, dismissed, unusable files
- Long prompt lines at the narrowest modal width, and where focus goes after accept and dismiss
