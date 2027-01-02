# Open Questions

Only questions the user has to answer go here. What an agent settles itself goes under "## Decisions" in the ticket's PRD, or in the ticket if it has no PRD. Start each answer with who gave it: "Answer (user):" or "Answer (<lane> agent):".

Orchestrators keep their questions outside the repo, in `~/Library/Application Support/Phase999/orchestrator-notes<project path>/openquestions.md`. This file is for ticket agents.

## Ticket #351, 2026-12-28

### Answered

- Merge PR #379 before v0.16.0 is published?
	- Answer (user): yes, a pending release should not hold up the pipeline. Until 0.16.0 is published, its local tag needs sorting out by hand before that release can continue

## Ticket #352, In Development lane, 2026-12-28

### Answered

- `v0.16.0` is on the local `main` only (checked 2026-12-28): publish it before this pull request merges?
	- Answer (user): yes, the user publishes it first. If the merge comes first, the app refuses to resume that release

## Ticket #354, Merge Request Review lane, 2026-12-28

### Answered

- May the review agent read `feature-map.md` and `docs/bugs.md`?
	- Answer (user): yes

## Ticket #362, Idea lane, 2026-12-28

### Answered

- Which key toggles single tickets: Command or Control?
	- Answer (user): Command-click. Control-click keeps opening the ticket menu

## Ticket #342, In Development lane, 2026-12-29

### Answered

- `in-dev/basic` and `prd/clear` no longer match their lane prompts. Update the eval cases in this PR, or in their own ticket?
	- Answer (user, 2026-12-29): yes, in their own ticket, #432

## Ticket #379, Design lane, 2026-12-28

### Open

- Is it OK that the board header collapses its extra buttons into `⋯` at the default 1280px window?
	- Merged as designed. The alternative is to keep Support permanently in `⋯` on the board, in a follow-up ticket

## Ticket #383 — Auto Run fails with "Could not fetch origin — Command failed" (Idea, 2026-12-28)

### Answered

- Should Auto Run start from an old `origin/main` when the fetch fails?
	- Answer (user, in #277): no, keep failing

## Ticket #371, Idea lane, 2026-12-28

### Answered

- May agents use grep in shell commands, or does the ban stay?
	- Answer (user): the ban stays. grep and rg are blocked because fff is faster than both, so agents use fff

## Ticket #371, In Development lane, 2026-12-28

### Answered

- May `CLAUDE.md` be committed to this repo?
	- Answer (user): no. App functionality must not depend on `CLAUDE.md` rules, because a new user has a different setup. Both project `CLAUDE.md` edits were undone
- Should the search rule ship to every user, and where does it go?
	- Answer (user): it does not ship. It goes in the user's global `CLAUDE.md`, so it was also taken off this board's rules lists

## Ticket #396, Idea lane, 2026-12-29

### Answered

- When do a lane's and a ticket's Full auto combine to run unattended?
	- Answer (user, from the ticket): lane off wins over the ticket. So both must be on

## Ticket #385, Merge Request Review lane, 2026-12-28

### Answered

- Can closing an orchestrator on another machine ship without a test on a second machine? (asked through the Lead Orchestrator)
	- Tested by the review agent over a real ssh connection to a temporary sshd on this Mac: ending the local `ssh -t` ended the remote Claude Code session in 6 to 8 seconds
	- Not covered: a machine that stops answering. The app doesn't check the remote process, so the row goes away as closed while the agent may keep running there until that machine notices the lost connection
	- User (2026-12-29): create a ticket for that test. Created #398
	- Answer (user, 2026-12-29): yes, merge #401 and leave that test to #398

## Ticket #391, In Development lane, 2026-12-29

### Open

- Does the write check refuse a fine-grained token with read-only Contents?
	- Not tested: only the user can create such a token. Checked against GitHub: a `gh` token passes on this repo and gets 403 on one it can't write to, and an invalid token gets 401

## Ticket #390, Merge Request Review lane, 2026-12-29

### Open

- May the new Release prompt be saved to the board?
	- Not yet. The Lead Orchestrator is asking the user. Nobody runs the PR's prompt SQL until the user approves it

## Ticket #401, Merge Request Review lane, 2026-12-30

### Answered

- May an agent launch the test app to check #401 in the running app, or will the user do that check?
	- Answer (user, relayed by the orchestrators): yes, the agent may, and may merge PR #416 if it works. Checked on a test copy: create, open settings, rename and delete each left `git status --porcelain` empty, and the default paths were shown

## Ticket #417, In Development lane, 2026-12-30

### Open

- May the three saved rules about this file (ticket agents, lane orchestrators, Lead) be changed to the wording in `docs/prd/t417-questions-only-for-the-user.md`?
	- Recommended: yes. Nothing is saved until the user approves the wording

## Ticket #416, In Development lane, 2026-12-30

### Answered

- Is it fine that the rule often picks "Needed" for a small ticket? "Not needed" came up in 4 of 9 eval runs
	- Answer (user, relayed by the orchestrators): add "Edge cases the app's existing behaviour already settles are not open choices." and run the evals again before merging
- Does the user approve the new wording of the saved PRD lane prompt?
	- Answer (user, relayed by the orchestrators): yes, that one line. It is written after the merge, once `main` is pulled
- With Full auto on, small tickets still mostly get "Needed": 5 of 6 eval runs, against 0 of 6 with it off. Merge PR #427 anyway, or change the rule again?
	- Answer (user, relayed by the orchestrators): merge it as it is

## Ticket #438, In Development lane, 2026-12-30

### Answered

- Should Ticket Points agents fill in the field themselves?
	- Answer (user, relayed by the Lead Orchestrator): yes, through `--story-points` on both ticket CLIs. The new lane prompt line is in PR #425; the saved prompt is unchanged


## Ticket #424, In Development lane, 2026-12-30

### Open

- May this board's saved rules be changed to the text under "Rules for this board" in `docs/prd/t424-ticket-agent-notes-folder.md`? Recommended: yes, once the release with the token is installed

## Ticket #451, In Development lane, 2026-12-30

### Open

- May this board's two saved rules about question files get the sentence under "Saved rules of this board" in `docs/prd/t451-ask-questions-in-the-app.md`? Recommended: yes, once a release with #451 is installed

## Ticket #349, Idea lane, 2026-12-31

### Answered

- Should #349 also fix the theme colors that already fail its contrast floors, or only stop new failures? Today `--color-hover` is below 1.32 in 14 of 17 themes, `--color-selection` in 3, and button text on the accent color is below 4.5:1 in 6. Fixing them changes how hover, selected text and accent buttons look in those themes. Recommended: only stop new failures, with today's failing ratios listed in the test, and fix the colors in their own ticket
	- Answer (user): yes to the recommendation, only stop new failures. The color fixes are #464

## Ticket #350, Idea lane, 2026-12-31

### Answered

- When a save still fails after both retries, does its side effect stay? Criterion 2 runs the side effect right away, but criterion 3 tests that it did not run. Recommended: it stays, the failure is logged and the error banner shows, and criterion 3 becomes "the side effect ran once, the save was tried three times, the failure was logged"
	- Answer (user): it stays, as recommended

## Ticket #471, Idea lane, 2027-01-01

### Answered

- Should tickets in No status also belong to one workflow? Every workflow has that column, so its tickets show in all of them today. Recommended: yes, a No status ticket belongs to the workflow it was created in or moved from, and existing ones or ones added from outside the app go to the active workflow. Otherwise No status stays a shared inbox for the whole board and only tickets in lanes are separated
	- Answer (user): yes, as recommended

## Ticket #459, Idea lane, 2027-01-01

### Answered

- Combine #459 (holding Enter reopens the Open Tab dialog) into #467 (one app-wide rule for held keys), or build #459 on its own first? Recommended: combine, with #459's openers and tests moved into #467, because #467's single rule would replace the fix #459 builds
	- Answer (user, relayed by the Lead Orchestrator): "yes but in the other direction. Combine 467 into 459". #459 stays and takes over #467's scope

## Ticket #472, Idea lane, 2027-01-01

### Answered

- When another project has unpublished edits to the shared workflow, should a publish replace them? Today they are kept and the row shows **Get update**. Recommended: yes, as the ticket's wording says. The replaced edits can't be recovered
	- Answer (user): yes
- Should a publish also update a copy that is locked in another project? Today a lock blocks updates. Recommended: no, the lock keeps holding it back, and it updates once unlocked
	- Answer (user): no. The other project automatically gets a clone of the locked workflow with its project name added to the end. The original workflow is updated but not selected there
