# PRD: ticket agents' query log outside the repo (#424)

Required: yes. It adds a prompt token and changes the live rules every ticket agent on this board runs with.

## What we're building
A `{{notes_folder}}` token the app fills with the project's notes folder, the one orchestrators already use. This board's rules then send every ticket agent's query log there.

## Who it's for
- The user, whose pulls and releases get blocked by a dirty main checkout
- Ticket agents, which today only get a relative path and can't know when it points at the main checkout

## Problem it solves
A ticket agent whose worktree is gone moves to the main checkout and appends to the tracked `docs/dbQueryList.md`. The edit stays uncommitted, so `git pull --ff-only` and the release both refuse to run.

## What was confirmed
- The query log rule is in five places on this board, not two: twice in the global agent rules, and once in the lane prompts of Product Requirements Document (`prd`), In Development (`in-development`) and Merge Request Review (`in-pr`). All five must change, or those lanes still get the old path
- No file under `SwimlaneAgentPrompt/` mentions the log
- `ticketAgentPrompt` (`src/shared/agents.ts`) puts the global rules in front of the lane prompt and then fills both, so one token reaches both. Agent files are filled with the same tokens
- `ticketTrackerOf` (`electron/ticketTracker.ts`) already knows the app's data folder. It returns `databasePath` only for the SQLite backend, so the notes folder can't be derived from `databasePath` when the API backend is on
- `BUILT_IN_TOKENS` (`src/shared/variables.ts`) comes from `ORCHESTRATOR_PROMPT_TOKENS`, so a token listed there is reserved without more code. If a board already has a variable with that name, `fillTokens` lets the built-in win
- The Variables tip in Lane settings lists every token, so it gains a line for agents and one for orchestrators

## How it should work

### The token
- Name: `{{notes_folder}}`, for ticket agents and lane orchestrators
- Value: `<app data folder>/orchestrator-notes<project path>`, absolute, no trailing slash and no quotes, so a rule can add a file name and quote the whole path
- This board: `/Users/nicktag/Library/Application Support/Phase999/orchestrator-notes/Users/nicktag/Code/Projects/Phase999/electron-app`
- The project path is the board's, never the worktree's
- Same value with the SQLite and API backends, and for terminal and headless runs
- Filled in the global rules, the lane prompt and the lane's agent file, like the Next Lane tokens. Ticket descriptions are not filled, as today
- The app only fills in the path. The rule tells the agent to create the folder if it is missing

### Runs on another machine
- The token becomes a note, as `{{database_path}}` does for orchestrators: `<notes folder is on another machine: don't write this file>`
- Nothing is lost: those agents can't reach the ticket database, so they have no queries to log
- The same applies to an orchestrator running on another machine

### Settings text
- The Variables tip explains the token in one line: the project's notes folder outside the repo, or a note when the agent runs on another machine
- Saving a board variable named `notes_folder` is refused with the existing "the app already uses the name" message

### Rules for this board (live database)
**Hold: no agent, in any lane, changes these until the user has approved the exact old and new text.** Start from each rule as it is saved at that time.

1. Global agent rules: replace the two query log rules with one
	> Record every DB query (SELECT, INSERT, UPDATE, DELETE) in "{{notes_folder}}/dbQueryList.md" (create it and its folder if missing). Only append, in one write per entry, with the ticket number in the heading: other agents write to it too. Never edit docs/dbQueryList.md in the repo.
2. Global agent rules: in the open questions rule, change only where the file is. #417 rewords the same rule, so keep its wording. With #417's text saved, the result is
	> Record a question in openquestions.md at the root of your worktree (create it if it does not exist already) only when the user has to answer it. Anything only the user can answer is a question, even if you carry on with a default. If you can settle it yourself from the ticket, the code or a test, it is a decision: add one line with the reason under "## Decisions" in the ticket's PRD, or in the ticket description if it has no PRD. When a question is answered, move it to Answered and start the answer with "Answer (user):" or "Answer (<lane> agent):". If you have no question for the user, add nothing to the file. If you have no worktree, or it is gone, use "{{notes_folder}}/openquestions.md" instead and change only your own entries. Never leave an edit to a tracked file in the main checkout.
3. Lane prompts `prd`, `in-development` and `in-pr`: remove the query log line. The global rule covers every lane

### Order
1. In Development ships the token. It does not touch the live rules
2. The release with the token is installed and running
3. The user approves the exact old and new text
4. The Release lane's agent saves the rule changes and checks one real launch prompt. If it stops before the new version runs or before the approval, it leaves this step on the ticket as not done

Saved earlier, agents would get a literal `{{notes_folder}}`.

## Acceptance criteria
- [ ] A ticket agent's prompt holds the real notes folder path wherever the global rules, lane prompt or agent file use the token
- [ ] The path is the same with the API backend, where there is no `databasePath`
- [ ] Two projects get two different folders, even when their folder names match
- [ ] A ticket agent or orchestrator on another machine gets the note, never this Mac's path
- [ ] A board variable can't be named `notes_folder`, in any letter case
- [ ] The Variables tips list the token
- [ ] After the rules change, no saved rule or lane prompt on this board tells a ticket agent to write `docs/dbQueryList.md`
- [ ] After the rules change, a Release lane agent whose worktree is gone logs a query, and `git status --porcelain` in the main checkout stays empty
- [ ] The Release dialog still names the dirty files, and a dirty main checkout still stops a release

## Out of scope
- Everything the ticket already lists as out of scope
- The Lead orchestrator's prompt and the global orchestrator rules: they already spell out the same folder
- Renaming the `orchestrator-notes` folder. Ticket agents share it as it is
- Published workflows and other boards that mention `docs/dbQueryList.md`

## Design
- Design 1 (attached) is an HTML mock on the app's own CSS: `Design/t424-notes-folder-tip.html`. Stitch timed out and saved no screen
- No new components, CSS or motion: one text line in each of the two Lane settings tips. The highlight in the mock only marks the new line
- Agent prompt tip, after `{{next_lane_id}}` and before "Ticket details are added automatically.":
> {{notes_folder}}: the project's notes folder, outside the repo (a message instead if the agent runs on another machine). Put quotes around it
- Orchestrator prompt tip, right after `{{project_name}}`:
> {{notes_folder}}: the project's notes folder, outside the repo (a message instead if the orchestrator runs on another machine). Put quotes around it
- "Put quotes around it" is there because the path contains a space and, unlike `{{database_path}}`, is not quoted for you
- Settings → Variables: `notes_folder` in any letter case shows the existing refusal, with the name in lower case
- Already there, not fixed here: the orchestrator tip is over 1,000px tall and does not scroll, so a shorter window cuts off its end. That is why the new line sits beside the project lines and not last

## Notes for In Development
- Get the folder from the main process beside `databasePath`, not from `$HOME` in shared code: the app's data folder can differ
- Tests: token filled in all three places, both backends, another machine, reserved name, and the prompt snapshots in `evals/static`
- Rule changes: back up the database first, one row each, then `PRAGMA integrity_check`

## Decisions
- Rule 2 keeps #417's wording and changes only where the file is (Lead orchestrator)
- The entries in `openquestions.md` that agents had settled themselves are left out, as #417 asks. The one open question about #439 is on that ticket (In Development agent)
- When the app could not say where its data is, the token becomes `<notes folder is not known: don't write this file>`, not a guess built from `$HOME` (In Development agent, from the note above)
- The Lead orchestrator's prompt does not fill the token: it fills only the board's variables today, and its prompt is out of scope (In Development agent, from `leadOrchestratorPrompt`)
- Same saved text: the open questions rule in `global_agent_rules_json` (#417 change 1, #424 rule 2). #424's text is #417's plus where the file is
- Save #417's change first, then #424's. If #424's is already saved, skip #417's change 1, or it drops the notes folder part (Merge Request Review agent)
- A saved variable already named `notes_folder` gets no migration: no board has variables saved and no release has them yet (Merge Request Review agent)

## Open questions
- May this board's saved rules be changed to the text under "Rules for this board"? Recommended: yes, once the release with the token is installed
