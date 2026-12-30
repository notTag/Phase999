# PRD — Ticket #401: stop creating empty prompt files for a lane

## What we're building
The app stops writing empty `AgentPrompt.md` and `AgentOrchestratorPrompt.md` files into a project. A lane still saves and shows the default path for both. The file exists only once someone puts text in it.

## Who it's for
Anyone who creates or edits lanes on a project kept in git, and anyone releasing from that project's main checkout.

## Problem
Creating a lane, or opening its settings, writes two untracked empty files into the main checkout. A release needs a clean tree, so it stops until a person commits or deletes them. This blocked 0.17.0 on 2026-12-28. The files hold nothing: prompts are saved in the database, and a missing file reads the same as an empty one.

## How it should work

| Action | Path on the lane | Project folder |
|---|---|---|
| Create a lane | Default path saved for both files | Nothing written |
| Open lane settings | An empty field gets the default path, as today | Nothing written |
| Rename a lane | Keeps its saved path, as today | Nothing written |
| Delete a lane with no prompt folder | Lane removed | Nothing left behind |
| Launch an agent or orchestrator | Missing file is skipped | Nothing written |
| Put a file at the shown path by hand | Unchanged | Used as additional context at the next launch |
| Add a published workflow, lane needs its own folder | Both paths point to that folder | Only files with text are written. No text in either: no folder |

- Existing files, empty or not, are left alone
- A locked workflow's lanes stay unchanged, as today
- The delete dialog offers "Also delete its prompt folder" only when the folder exists. That check is already there, so lanes without a folder won't show the checkbox

## Design
Not needed. No control, text or layout changes.

## Decisions (PRD agent)
- **Keep the name `lane:ensure-markdown-files`.** It will only save paths, but renaming it touches the bridge, web bridge, store and tests for no change in behavior
- **Updating a published workflow can still empty a file that has text.** `writePrompt` does this when the new version has no prompt. It changes an existing file and creates none, so it stays

## Technical direction
1. `electron/agentMarkdown.ts`: remove `ensureDefaultLaneMarkdown` and `writeMissingLaneMarkdown`. Nothing else in the app calls them
2. `withDefaultLaneMarkdownFiles` (`electron/ipcHandlers.ts`): fill each empty field with `resolveAgentMarkdownPath({ ...laneFolder, kind, filePath: '' })`. Keep the locked workflow and missing project checks. Rename it to say it saves paths, for example `withDefaultLaneMarkdownPaths`
3. `writeToSeparateFolder` (`electron/ipcHandlers.ts`): write only prompts that are not `''`, and create the folder only when there is one to write. Return both paths either way
4. `freePromptCopyFolder` marks a name as taken when its folder is on disk or a saved lane uses it. With no folder on disk, two lanes in one workflow could get the same one. Keep the names chosen during the write in a set and check it too. Compare without case, as `sameFolderName` does
5. `writePrompt` needs no change: it already returns early when the text is empty and there is no file

## Tests
- `agentMarkdown.test.ts`: remove the `ensureDefaultLaneMarkdown` tests
- `ipcHandlers.test.ts`:
	- `lane:create` returns both default paths and `SwimlaneAgentPrompt/` doesn't exist (replaces the #175 expectation of empty files)
	- `lane:ensure-markdown-files` fills empty fields, writes nothing and leaves a hand-written file as it was
	- A file added at the saved path is read as context, also after a rename
	- A separate folder with one prompt gets one file; with none it gets no folder
	- Two lanes with the same folder name and no prompt text get different paths
- In the running app, on a clean throwaway git project: create, open settings, rename, delete. `git status --porcelain` is empty after each. Name the test project for #401 and remove it afterwards

## Docs
`feature-map.md`: the Agent markdown file entry ("Empty file created automatically", "except for creating it empty") and the Agent Orchestrator markdown file entry ("created empty if missing").

## Acceptance criteria
As listed on the ticket.

## Out of scope
- The release check, and naming dirty files in its dialog (#424)
- `docs/dbQueryList.md` entries making main dirty (#424)
- Removing empty prompt files that already exist, in this repo or others
- Published workflows with prompt text: those are real files and still need a commit
