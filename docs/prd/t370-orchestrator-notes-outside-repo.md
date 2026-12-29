# PRD — #370 Orchestrators keep their notes outside the repo

Branch `t370-openquestions-md-edits` · worktree `.worktrees/t370`

## Verdicts
- PRD required: yes. It changes the live rules every orchestrator on this board runs with
- Design: not needed. Only saved rules text and Markdown files change, no app UI
- Next lane: In Development (Next Lane rule 2)
- App code: no change

## What we're building
A folder per project, outside the repo, where orchestrators keep open questions and any DB query log. Their saved rules point there and forbid leaving edits in the main checkout.

## Who it's for
The user, whose pulls and releases get blocked, and the orchestrators, who have no worktree or PR to land edits with.

## Problem it solves
The Lead's edits to `openquestions.md` stay uncommitted in the main checkout. The release refuses to run on a dirty checkout, and `git pull` can fail.

## What was confirmed
- **Cause:** the last line of this board's saved Lead prompt (`projects.lead_orchestrator_prompt`): "Record all open questions and answers (if available) in an openquestions.md, create it if it does not exist already."
- The app's built-in Lead prompt has no such line (`DEFAULT_LEAD_ORCHESTRATOR_PROMPT`, `src/shared/orchestrator.ts`)
- The Lead never gets the global orchestrator rules (`leadOrchestratorPrompt`), and lane orchestrators do (`orchestratorPrompt`). So the rule has to be saved in both places
- Neither gets the global agent rules, where ticket agents are told to use `openquestions.md` and `docs/dbQueryList.md`. Those rules stay as they are
- No orchestrator rule asks for `docs/dbQueryList.md` today. The new rule covers it in case one does
- Two release checks need a clean tree: `dirtyTreeProblem` in `electron/release.ts`, and step 1 of the Release orchestrator's prompt. Both stay
- The Release orchestrator also reads `openQuestions.md` to find patterns (saved prompt of lane `in-dev`), so it must read the new file too

## How it should work

### File location
- `~/Library/Application Support/Phase999/orchestrator-notes<project path>/openquestions.md`
- A query log, if one is ever needed, goes beside it as `dbQueryList.md`
- This board: `~/Library/Application Support/Phase999/orchestrator-notes/Users/nicktag/Code/Projects/Phase999/electron-app/openquestions.md`
- Using the whole project path as folders means two projects can't share a file, even with the same folder name
- The path has a space, so quote it in shell commands, with `$HOME` instead of `~`

### Rule changes (live database, this board only)
1. **Lead prompt:** replace the line quoted above. Write the path out in full, because the Lead prompt doesn't fill in `{{project_path}}`
	> Record all open questions and answers in "$HOME/Library/Application Support/Phase999/orchestrator-notes/Users/nicktag/Code/Projects/Phase999/electron-app/openquestions.md" (create it and its folder if missing). Read it again right before each edit and change only the entries you mean to. Log any DB queries in dbQueryList.md in the same folder. Never edit openquestions.md, docs/dbQueryList.md or any other tracked file in the main checkout.
2. **Global orchestrator rules:** add one rule. `{{project_path}}` is filled in here
	> Keep open questions and answers in "$HOME/Library/Application Support/Phase999/orchestrator-notes{{project_path}}/openquestions.md", and any DB query log in dbQueryList.md beside it (create them and the folder if missing). Read the file again right before each edit and change only your own entries. Never leave an edit to a tracked file in the main checkout: the only edits allowed there are ones your lane instructions tell you to commit and push in the same step.
	- The exception is for the Release orchestrator, which commits `feature-map.md`
3. **Release lane prompt** (`swim_lanes.current_agent_orchestrator_prompt`, lane `in-dev`): the "Review the openQuestions.md file" line should name both files, the repo's and the new one

### Moving the existing section, once
1. Create the new file from the "Lead orchestrator" section of `openquestions.md`. Take it from the main checkout's working copy, which may hold newer uncommitted edits than `main`
2. Save the three rule changes
3. Ask the orchestrator to tell the running Lead about the new file. A running session keeps its old prompt until it is started again
4. Remove the section from `openquestions.md` in this branch's PR. Leave a line saying where orchestrator questions live now
5. Right before the merge, copy over any entry added to the old section since step 1. If the main checkout has uncommitted edits to that file by then, make sure they are in the new file, then report it: discarding them needs the user's yes

## Out of scope
- Loosening the release check
- Questions in the database or on a screen in the app
- Changing the built-in prompts, other boards, or published workflows. The published copies that mention `docs/dbQueryList.md` do so in ticket agents' prompts

## Acceptance criteria
- [ ] The Lead's launch prompt names the new file and no longer tells it to write `openquestions.md` in the repo
- [ ] A lane orchestrator's launch prompt has the new rule with the real project path filled in
- [ ] After an orchestrator adds and answers a question, `git status --porcelain` in the main checkout is empty
- [ ] `git pull` then works, and the Release dialog shows no uncommitted-changes blocker, with no manual commit
- [ ] Every entry of the old "Lead orchestrator" section is in the new file
- [ ] Ticket agents' rules are unchanged, and their questions still arrive through their PR

## Notes for In Development
- Back up the database first. Change only the text described, one row each, then run `PRAGMA integrity_check`
- `global_orchestrator_rules_json` is a JSON array of strings: append to it, don't rewrite it
- Check the two launch prompts by building them from the saved rules (`leadOrchestratorPrompt`, `orchestratorPrompt`), not by launching an orchestrator

## Open questions
None
