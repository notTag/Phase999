# PRD — Ticket #417: only questions for the user go in openquestions.md

Branch `t417-keep-questions-the` · worktree `.worktrees/t417`

## What we're building
New wording for the three saved rules that tell agents what to write in `openquestions.md`, and a one-time trim of the repo's copy. No app code.

## Who it's for
- The board's owner, who has to find the questions that wait on them
- Ticket agents, lane orchestrators and the Lead, who get one test for "is this a question?"

## Problem
- `origin/main`'s file has 2,975 lines and 600 answers (2026-12-30). Nearly all were asked and answered by the same agent
- The only entries listed as open are one #342 question, written twice, and the user has already answered it (see "Trim", step 3)
- The rules say "record all open questions and answers". They don't say what counts as a question, where a decision goes, or to name who answered

## How it should work
1. Only the user can answer it → it is a question. It goes in the file under Open, even when the agent carries on with a default.
2. The agent can settle it from the ticket, the code or a test → it is a decision. It goes under `## Decisions`, one line with the reason.
3. An answered question moves to Answered and says who answered.
4. No question for the user → the agent adds nothing to the file, not even a "None" section.

Where decisions go:

| Who | Where |
|---|---|
| Ticket agent, ticket has a PRD | `## Decisions` in the PRD |
| Ticket agent, no PRD | `## Decisions` in the ticket description |
| Orchestrator or Lead | Their next status message |

The ticket's `## Open questions` section stays as it is. Orchestrators and the Release dialog read it (`hasOpenQuestions` in `electron/release.ts`), so decisions never go there.

## Changes

All three are on the `projects` row with `path = '/Users/nicktag/Code/Projects/Phase999/electron-app'`.

### 1. Ticket agents: `global_agent_rules_json`
Old:

```
Record all open questions and answers (if available) in an openquestions.md, create it if it does not exist already.
```

New:

```
Record a question in openquestions.md (create it if it does not exist already) only when the user has to answer it. Anything only the user can answer is a question, even if you carry on with a default. If you can settle it yourself from the ticket, the code or a test, it is a decision: add one line with the reason under "## Decisions" in the ticket's PRD, or in the ticket description if it has no PRD. When a question is answered, move it to Answered and start the answer with "Answer (user):" or "Answer (<lane> agent):". If you have no question for the user, add nothing to the file.
```

### 2. Lane orchestrators: `global_orchestrator_rules_json`
Replace only the opening words `Keep open questions and answers in "$HOME/…/openquestions.md", and any DB query log in dbQueryList.md beside it (create them and the folder if missing).` The path keeps its `{{project_path}}`, and everything from "Read the file again right before each edit" on stays.

New opening:

```
Keep questions the user has to answer, and their answers, in "$HOME/Library/Application Support/Phase999/orchestrator-notes{{project_path}}/openquestions.md", and any DB query log in dbQueryList.md beside it (create them and the folder if missing). Anything only the user can answer is a question. What you can settle yourself is a decision: put it, with a one-line reason, in your next status message. Start each answer with "Answer (user):" or "Answer (<lane> orchestrator):".
```

### 3. Lead: `lead_orchestrator_prompt`
Replace only the first sentence of the last bullet, `Record all open questions and answers in "…" (create it and its folder if missing).` The rest of the bullet stays.

New first sentences:

```
- Record questions the user has to answer, and their answers, in "$HOME/Library/Application Support/Phase999/orchestrator-notes/Users/nicktag/Code/Projects/Phase999/electron-app/openquestions.md" (create it and its folder if missing). Anything only the user can answer is a question. What you can settle yourself is a decision: put it, with a one-line reason, in your next status message. Start each answer with "Answer (user):" or "Answer (Lead):".
```

### 4. The header of the repo's `openquestions.md`

```
# Open Questions

Only questions the user has to answer go here. What an agent settles itself goes under "## Decisions" in the ticket's PRD, or in the ticket if it has no PRD. Start each answer with who gave it: "Answer (user):" or "Answer (<lane> agent):".

Orchestrators keep their questions outside the repo, in `~/Library/Application Support/Phase999/orchestrator-notes<project path>/openquestions.md`. This file is for ticket agents.
```

### 5. Trim the repo's `openquestions.md`
Merge `origin/main` into the branch first, because the branch copy is over 700 lines behind. Go by entry, not by the line numbers here.

1. Keep every answer from the user, whatever the label looks like: `Answer (user)`, `(user, in #277)`, `(user, from the ticket)`, `(user, relayed by the orchestrators)`, and "User (<date>):" lines. Keep the question above each one.
2. Drop answers labelled as an agent's, including `(agent default)`, `(Design agent default)`, `(Lead orchestrator)`, `(orchestrator)`, `(from the PRD)`, `(from the code)` and `(tested live)`. Before dropping, check the `(agent default)` ones for a choice only the user could make. If one is still undecided, keep it under Open.
3. #342's open question (`in-dev/basic` and `prd/clear` eval cases, listed in two lanes) becomes one Answered entry: "Answer (user, 2026-12-29): yes, in their own ticket, #432". Source: the #342 entry in the Lead's file.
4. Read each unlabelled answer (25 in the branch copy; there may be more on `main`). If the commit, PR or ticket shows that the user gave it, keep it and add the label. Otherwise drop it. Two look most like the user's:
	- #351: "Merge PR #379 before v0.16.0 is published?"
	- #352: "`v0.16.0` is on the local `main` only …: publish it before this pull request merges?"
5. Remove headings with nothing left under them, including "None" sections.

List the unlabelled answers and what happened to each in the PR body.

## Applying it
- Don't write the saved prompts until the user approves the wording
- Rules 1 to 3 are live database writes, not part of the PR. Apply them after that approval
- Back up with `.backup` first. Write all three in one transaction, each with a `WHERE` that checks the old text is still there, then run `PRAGMA integrity_check`
- The JSON columns stay valid JSON (`json_valid` = 1) with the same number of rules in the same order
- Put the old and new text of all three rules in the PR body, so they can be put back
- Trim last, just before the PR, and again after any later merge of `origin/main`
- Agents already running keep the old rule. A few old-style entries may still arrive; they need no second trim in this ticket

## Acceptance criteria
- [ ] All three saved rules say that only questions for the user go in the file, where decisions go, and to name who answered
- [ ] Every other rule, and the rest of the Lead prompt, is unchanged character for character, including the orchestrators' file path and the "read again" part
- [ ] `openquestions.md` holds only open questions and answers from the user, under the new header
- [ ] The PR lists each unlabelled answer as kept or dropped, with the reason
- [ ] No open question is lost. #342's is there once, as answered
- [ ] A ticket agent started after the change, on a ticket where it only makes its own decisions, adds nothing to `openquestions.md` and lists them under `## Decisions`

## How to check
- Compare the three columns with the backup: only the text above differs
- Compare the user answers before and after the trim: the same set, plus #342's and any relabelled ones
- Start one agent on a throwaway ticket named for #417. Check its output against the last criterion, then delete the ticket, tab, branch and worktree

## Out of scope
- Trimming the orchestrators' own file outside the repo
- Answering questions in the app (#402), standing answers (#356)
- `docs/dbQueryList.md` and its duplicated rule
- The same rules on other boards

## Risks
- An agent may call a real user question a "decision" to finish sooner. The rules say "anything only the user can answer is a question" for this reason
- Other branches append to `openquestions.md`, so the trim can conflict. A conflict is settled by applying the trim rules to the new entries

## Decisions
- A PRD is needed: the exact rule text and the trim rules have to be settled before anyone edits live board data (PRD agent)
- Decisions go in one place, the PRD if there is one, so they aren't written twice (PRD agent)
- Orchestrators and the Lead put every decision in their next status message. The app tells the Lead, and lane orchestrators on the default prompt, never to write to the ticket database (In Development agent, from `orchestrator.ts` and `orchestratorDefaultPrompts.ts`)
- #351 and #352's merge questions count as the user's answers, from the session transcripts (In Development agent)
- #354's answer is kept as the question the user said yes to: may the review agent read the two files (In Development agent, from the transcript)
- #379's header question, #390's Release prompt and #391's fine-grained token test stay open: no answer from the user was found for them (In Development agent)
- Agents with no question write nothing. "None" sections are part of what fills the file today (PRD agent)
- `(agent default)` answers count as the agent's, not the user's (PRD agent, from the label)

## Design
Not needed. Only saved agent rules and a Markdown file change; nothing in the app's screens does.

## Open questions
- May the three saved rules be changed to the wording above? Recommended: yes
