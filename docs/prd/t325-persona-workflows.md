# #325 — Persona Workflows

## Verdicts
- PRD required: yes. No code changes, but the delivery path (publish flow, prompt files, store rows) and the verification steps need pinning down so the work doesn't turn into hand-written SQL.
- Design: no. No screen, component or UX change. The workflows are content that flows through existing Settings → Workflows UI. Next Lane rule 2 → In Development.

## What
Two starter workflows in the Workflow Store, each made of lanes named for a role, with agent prompts written in that role's voice:
- **Development Company**: 9 lanes, idea to release.
- **Influencer Content Team**: 9 lanes, idea to posting to analytics.

Prompt sources live in the repo so the workflows can be rebuilt and reviewed.

## Who
- Board owners who want a ready-made team instead of writing lane prompts from scratch.
- Non-developers (creators, small content teams) who are new to the tracker and need a non-code example of agent lanes.
- The product owner, checking whether "personas" are worth building as a real entity (see Out of scope).

## Problem
- Personas exist only as an idea. A lane is a name plus a prompt, and nothing shows what a role-based team looks like in practice.
- New boards start empty or copy the Development Workflow, which is written for one specific dev process.
- Building a 9-lane workflow with good prompts takes hours. A template makes it one click: **Add from store**.

## How it should work

### Delivery: no app code
Use the existing publish path (`publishWorkflow`) through the app UI. Don't insert `workflow_store` rows by hand: publishing also writes `workflow_store_versions`, the sync fingerprint and the prompt files, and a hand-written row would skip all three.

1. Write both prompt sources in the repo first (see Sources).
2. In the app, on a throwaway board (an isolated DB copy per the run-app memory, or a scratch project on the live DB), create the workflow, add the 9 lanes in order and paste each lane's agent prompt.
3. Set each lane's `next_lane_id` to the following lane so Next Lane moves work out of the box. The QA → In Development and Compliance → Script/Production send-backs are described in the prompts. Don't encode them as lane config.
4. **Done** lane: `closes_ticket` on, empty agent prompt.
5. Publish under the exact names `Development Company` and `Influencer Content Team`.
6. Remove the throwaway board/workflow afterwards. The store entries stay.

### Sources
- `docs/persona-workflows/development-company.md`
- `docs/persona-workflows/influencer-content-team.md`

Each file has one section per lane, in order: lane name, role, exit criteria, then the full agent prompt in a fenced block, copied exactly as pasted into the app. The file is the source of truth. If a prompt changes, edit the file, then republish.

### Shared prompt shape (every non-Done lane)
Same skeleton as the Development Workflow Idea lane:
1. On start, tell the orchestrator you've begun ticket N.
2. Do the role's work on the ticket (below).
3. Record the output on the ticket: description section, checklist, attachments or links.
4. No open questions → move to the next lane. Open questions → stay, list them.
5. Report to the orchestrator: ticket number, current status, next status, and whether the tab may close (only with 0 open questions).
6. Never close your own tab.
7. Write in the role's voice ("As Director of Product, …"), scoped to that role's job. Don't do the next lane's work.

### Development Company lanes
| # | Lane | Persona | Work / exit |
|---|------|---------|-------------|
| 1 | Idea | Founder / CEO | Problem, target user, why now. Exit: value is clear |
| 2 | PRD | Director of Product | User stories, acceptance criteria, out of scope, success metric. Exit: no open product questions |
| 3 | Dev Planning | Engineering Manager | Tasks, files/modules touched, risk, size. Creates branch + worktree and notes both on the ticket |
| 4 | Design | Product Designer | Screens and states (empty/loading/error), reuses the existing design system, attaches mockups |
| 5 | In Development | Software Engineer | Implements, adds the check that fails if the logic breaks, opens the PR |
| 6 | Merge Request Review | Staff Engineer | Reviews for correctness, security and over-engineering. Requests changes or approves |
| 7 | Verification | QA Engineer | Runs the app, exercises the acceptance criteria, compares against design. On failure files bugs and sends the ticket back to In Development |
| 8 | Release | Release Manager | Merges, tags/versions, writes release notes, confirms it shipped |
| 9 | Done | — | Terminal, no agent |

### Influencer Content Team lanes
| # | Lane | Persona | Work / exit |
|---|------|---------|-------------|
| 1 | Idea | Creator (Talent) | Idea, hook, platforms, audience, sponsor if any |
| 2 | Brief | Content Strategist | Goal (reach/engagement/conversion), format per platform, posting window, KPIs, sponsor deliverables |
| 3 | Script | Scriptwriter | 3-second hook, script/shot list, captions, on-screen text, CTA |
| 4 | Production | Producer / Editor | Shoot list, edit notes, cuts (9:16, 1:1, 16:9), thumbnail/cover, asset links on the ticket |
| 5 | Review | Brand & Compliance Reviewer | Sponsor terms, #ad/paid-partnership disclosure, music/asset licensing, brand safety. On failure sends the ticket back to Script or Production with the reason |
| 6 | Schedule & Post | Social Media Manager | Per-platform caption, hashtags, alt text, schedule. Posts only after explicit human approval. Records live URLs |
| 7 | Engage | Community Manager | Drafts replies for the first 48h (for approval), flags issues, turns audience questions into new Idea tickets |
| 8 | Performance | Analyst | After the window: views, watch time, engagement rate, follower change, sponsor KPIs vs. the brief, plus a one-line lesson |
| 9 | Done | — | Terminal, no agent |

### Safety rules written into the prompts
- **Schedule & Post**
  - Never publishes, schedules or replies publicly without an explicit "approved" from the human on this ticket, in this run.
  - Looks for a posting connector, CLI or scheduler. If none is connected, it produces a ready-to-post package (per-platform caption, hashtags, alt text, asset links, schedule time) and asks the human to post, then records the URLs they give back.
  - Refuses to post if the Review lane's disclosure check isn't recorded on the ticket.
- **Review**: the disclosure check is a hard gate. A sponsored post without visible #ad or paid-partnership labelling never moves forward.
- **Engage**: replies are drafts until approved. Same approval rule as posting.

## Acceptance criteria
- [ ] The Workflow Store has `Development Company` with 9 lanes in the order above. Each non-Done lane has a persona agent prompt. Done has none.
- [ ] The Workflow Store has `Influencer Content Team` with 9 lanes in the order above, same rule.
- [ ] The Social Media Manager prompt posts only after explicit human approval and falls back to a ready-to-post package when no posting tool is connected.
- [ ] The Brand & Compliance prompt checks sponsor disclosure before anything reaches Schedule & Post.
- [ ] Each workflow added to a fresh board via **Add from store** arrives with its lanes in order and prompts that match the repo sources exactly.
- [ ] `docs/persona-workflows/development-company.md` and `docs/persona-workflows/influencer-content-team.md` are committed.
- [ ] `git diff main --stat` shows only `docs/` changes. No app code.

## Verification (In Development → PR)
- Fresh board on an isolated DB copy → Settings → Workflows → Add from store, once per workflow.
- Check lane names and order. Diff each lane's prompt against the repo source file.
- Check that publishing again with no changes doesn't report an update pending (the fingerprint matches).
- Include screenshots of both workflows' lanes on the board in the PR.

## Success metric
At least one real board other than the dev board adds a persona workflow from the store, and the follow-up decision about a first-class persona entity is made with that usage in hand.

## Out of scope
- A first-class persona entity (name/avatar/fields on a lane). That's new code and a follow-up ticket.
- Shipping these workflows seeded into the app for every user. Also new code.
- Building posting integrations for any platform.
- Tuning per-lane model or agent choice beyond the defaults.
- Orchestrator prompts beyond the store's defaults. Agent prompts only.

## Risks
- Publishing from the live DB board: the dev board must not pick up these lanes. Use a throwaway board, then remove it.
- Prompt drift between the repo file and the store: the repo file wins, and republishing fixes it.

## Branch / worktree
- Branch `t325-persona-workflows`
- Worktree `/Users/nicktag/Code/Projects/ProjectTracker/electron-app/.worktrees/t325`
