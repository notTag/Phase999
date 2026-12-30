# PRD — #380 Swimlane options

Branch `t380-swimlane-options` · worktree `.worktrees/t380`

## Verdicts
- PRD required: yes. It changes what every Auto Run and Full auto handoff launches, and it runs user scripts
- Design: done
- Next lane: In Development (design done)

## Design
Mock: `Design/t380-swimlane-options.html`, on the app's real CSS, 13 frames. Its "NEW CSS" block goes in `src/styles/ticket-modal.css`, after the `.modal-section` rules. Attached to the ticket as "Design 1". Stitch timed out with no screen. Where this section differs from the rest of the PRD, this section wins.

### The control
- **Look:** the board's view switch, smaller: three 36×26 icon buttons in a bordered track, 32px tall. The chosen one has a tinted slider with a border, so it doesn't rely on color
- **Icons:** new `SparkleIcon`, `ScriptIcon` (page with a prompt) and `NoneIcon` (circle with a slash) in `src/components/icons`, 16px. Paths are in the mock
- **Placement:** in a `.runner-section` wrapper, before the `<details>` and outside it, positioned over the right end of the heading row. Its clicks and keys then can't toggle the section. Tab reaches the control, then the heading
- **Names:** group "Agent section runs" / "Orchestrator section runs"; buttons "Agent", "Script", "None"
- **Motion:** the slider moves in 180ms, like the view switch. None with reduced motion
- **Before switching:** save held edits first, as `PromptViewToggle` does with `before-switch`. Focus stays on the pressed button
- **Eye menu:** no new entries. On Script or None the section always shows, even with all its fields hidden, so a script path can't become unreachable

| Button | Agent tooltip | Orchestrator tooltip |
|---|---|---|
| Agent | Agent: an agent works each ticket | Agent: an orchestrator watches the lane |
| Script | Script: your script runs once per ticket | Script: your script runs once per launch |
| None | None: nothing runs for tickets | None: no orchestrator runs |

### Script path field
- Styled like the markdown file fields, with an info tip listing the environment variables and saying that the script moves its own ticket
- Hint, Agent: "Runs on this Mac once per ticket, in the ticket's worktree or the project folder."
- Hint, Orchestrator: "Runs on this Mac once per launch, in the project folder."
- Blank, replacing the hint: "Auto Run won't start until you set a path." Not red, since the user has only just switched
- Not starting with `/` or `~`, in red: "Must start with / or ~." Whether the file exists and is executable is checked only at launch

### Auto Run section
| Field | Shown when |
|---|---|
| Agent, Model | Agent section is Agent |
| Shell | Either section is Agent or Script |
| Worktree and branch per ticket | Agent section is Agent or Script |
| Machine | Agent section is Agent. On Script, only when a remote machine is saved, with "Scripts run only on this Mac. Choose Local." in red. Otherwise the user couldn't fix the refusal |
| Next Lane, Counts as closed | Always. Next Lane also sets the card's ready label |

With the ticket agent hidden, an orchestrator on "Same as ticket agent" / "Same as ticket model" reads "Claude Code (default)" / "CLI default", as the orchestrator-only dialog does today.

### Auto Run dialog
| Agent / Orchestrator | Title | Layout |
|---|---|---|
| Script / any | Run 3 ticket scripts, one per ticket | Left column "Ticket scripts": the path and "Runs on this Mac. Change it in lane settings." |
| Any but None / Script | By the Agent section | Right column "Orchestrator script": the path and "Runs once, on this Mac. Change it in lane settings." |
| Any but None / None | By the Agent section | One column, no Orchestrator |
| None / Agent | Start In Dev orchestrator | One column. "Nothing runs for the tickets in this lane. Only the orchestrator starts." |
| None / Script | Run In Dev orchestrator script | One column. "Nothing runs for the tickets in this lane. Only the orchestrator script starts." |

- The path is text, not a field
- The --yolo checkbox hides for scripts. The separate-window checkbox says "ticket scripts" or "orchestrator script" as needed, and hides when only one kind of session starts
- Lead checkbox off: "Needs an orchestrator agent, and this lane's Orchestrator is set to Script. Change it in lane settings." (or "None")
- A blank path, or a script set to a remote machine, shows its refusal above the buttons in red with Run disabled, like today's machine blockers. If the orchestrator script's machine is remote, its Machine field shows so it can be changed
- Other refusals come back from launch as the error toast

### Board and ticket
- **Disabled Auto Run and ▶ Run:** `aria-disabled="true"` and ignore presses, not `disabled`, so the reason is reachable by keyboard. The reason is the tooltip
- **▶ Run with None:** "No agent or script runs for tickets in this lane. Change it in lane settings." This replaces "the same reason" above, because the lane's orchestrator may still run
- **Auto Run tooltip:** the script's file name replaces the agent name: "Auto Run 3 — one Ghostty tab per ticket, running release-ticket.sh"
- **Card badges:** same dots and glyphs, labelled "Script running", "Script succeeded", "Script failed", "Script interrupted"
- **Ticket modal and right-click menu, headless script:** "■ Stop script", then "Stopping…", with "Script running · headless" and "Stopping script…" beside it

Checked as a static mock in headless Chrome, Solarized Light and Dark. Not checked: the running app, real focus and tooltips, high-contrast themes, a 960px window.

## What we're building
A three-way control on the Agent and Orchestrator sections of lane settings. Each section independently picks what runs: an agent, a script, or nothing.

## Who it's for
Anyone running tickets through lanes who has steps that don't need an AI agent, or lanes where nothing should start.

## Problem it solves
- A lane can only run agents, so mechanical steps cost tokens and can vary between runs
- "Nothing runs here" can only be said by emptying the prompt and markdown file, which loses them
- Terminal Auto Run always opens an orchestrator, even when the lane doesn't need one

## How it should work

### The control
| Choice | Icon | Section body |
|---|---|---|
| Agent | Sparkle | What it shows today |
| Script | Script note | One field, "Script path" |
| None | N/A | Agent: "No agent or script runs for tickets in this lane." Orchestrator: "No orchestrator or script runs for this lane." |

- Right-aligned on the section's heading row, and still visible when the section is collapsed
- Switching hides the other choices' fields and keeps their values
- Using it never opens or closes the section. The "prompt missing" warning in the Orchestrator heading shows only for Agent
- Existing and new lanes start on Agent in both sections

### What launches
| Agent section | Orchestrator section | Auto Run |
|---|---|---|
| Agent | Agent | As today |
| Agent | Script | Ticket agents, plus the orchestrator script once |
| Agent | None | Ticket agents only |
| Script | Agent | One script per ticket, plus the orchestrator |
| Script | Script or None | One script per ticket, plus the orchestrator script if chosen |
| None | Agent or Script | The orchestrator or its script alone |
| None | None | Button disabled: "Nothing runs in this lane. Change it in lane settings." |

- Full auto follows the same choices. A ticket entering a lane whose Agent section is None starts nothing, even with a saved prompt
- With None on Agent, the ticket's own ▶ Run is disabled with the same reason
- With no orchestrator agent, ticket agents get the existing "No orchestrator is watching this ticket" instruction
- An Auto Run with no tickets starts only the orchestrator or its script. With None on Orchestrator the button is disabled: "No tickets to run."
- Changing the choice affects later launches only. Nothing already running is stopped

### Scripts
- The path is absolute or starts with `~`, and must be an executable file on this Mac. It runs directly, so its `#!` line picks the interpreter
- It runs where the lane is set to run: a terminal tab, or headless
- A ticket script starts in the ticket's worktree, or the project folder when worktrees are off. An orchestrator script starts in the project folder
- Exit code 0 is recorded as succeeded, anything else as failed. Output is saved for headless runs; terminal output stays in the tab
- The script moves its own ticket, in both modes. Exit 0 doesn't complete or move it, unlike a successful headless agent, so a script behaves the same in a tab and in the background
- Local only. If the ticket or orchestrator script would run on a remote machine, it is refused

Environment variables:
| Variable | Ticket script | Orchestrator script |
|---|---|---|
| `PHASE999_PROJECT_PATH`, `PHASE999_DATABASE_PATH` | Yes | Yes |
| `PHASE999_LANE_ID`, `PHASE999_LANE_NAME` | Yes | Yes |
| `PHASE999_TICKET_ID`, `PHASE999_TICKET_NUMBER`, `PHASE999_TICKET_TITLE` | Yes | No |
| `PHASE999_BRANCH`, `PHASE999_WORKTREE_PATH` (empty when there is none) | Yes | No |
| `PHASE999_NEXT_LANE_ID` (the unconditional next lane, empty when there is none) | Yes | No |
| `PHASE999_TICKET_IDS` (comma-separated, empty when started without tickets) | No | Yes |

### Refused launches
Checked before any tab, worktree or run record is created. The message names the lane and the problem:
- "In Dev: no script path set for the ticket script."
- "In Dev: script not found: ~/bin/release.sh"
- "In Dev: script isn't executable. Run chmod +x ~/bin/release.sh"
- "In Dev: scripts run only on this Mac, and #42 is set to run on studio."

A bad path in either section refuses that lane's whole launch. A Full auto refusal shows as the "Full auto did not start" error.

### Settings to hide
- Agent section on Script or None: hide the agent and model in the lane's Auto Run section and in the Auto Run dialog. For Script, keep shell, worktree and next lane
- Orchestrator section on Script or None: hide its agent, model, machine and polling
- Lead orchestrator checkbox in the dialog: disabled unless the Orchestrator section is Agent, with a hint saying why
- Dialog titles say "script" rather than "ticket agent" for script lanes
- Machine: hidden for scripts. A machine saved earlier still counts, so the refusal message says where to change it

## Requirements
- R1: Add `agentRunner` and `orchestratorRunner` (`'agent' | 'script' | 'none'`, absent means agent), `agentScriptPath` and `orchestratorScriptPath` to `SwimLane`. Carry them through the storage schema, row mappers and IPC validators. Reject unknown runner values at the IPC boundary
- R2: `laneHasAgentWork` and `laneMayHaveAgentWork` answer from the choice first: None is false, Script is true, Agent is today's rule. This covers Full auto and the lane lists in orchestrator prompts
- R3: Apply the launch table in all three paths: `launchTerminalAutoRun`, `launchHeadlessAutoRun` and `startFullAutoHandoffs`. Put the decision in one shared function
- R4: The main process reads the script path from the saved lane, checks it and builds the command. The renderer sends only the lane and tickets, never a script path
- R5: Quote the path and every environment value with `shellQuote`, and replace line breaks in values with spaces. Ticket titles can come from GitHub issues, so treat them as hostile
- R6: For scripts, the exit marker stores the exit code instead of only existing. The 60 s run check records succeeded or failed from it, without the 45-minute wait. A closed tab with no marker is recorded as interrupted. Agent markers behave as before
- R7: Script runs have no agent session, so they offer no Resume. Mark the run record as a script, so labels say "Script running" and no agent name is shown
- R8: A running headless script can be stopped from the ticket, which ends its whole process group and records it as interrupted. Terminal scripts are stopped in their tab
- R9: If the lane's orchestrator script is still running, another launch doesn't start a second one and says so. Wrap its tab in an exit marker too, so a finished script in an open tab doesn't count as running
- R10: When ticket scripts run under an orchestrator agent, its prompt says these tickets are run by scripts that send no messages, and to read their result from `agent_run_json`. If the lane's polling is off, turn it on for that launch, as remote runs already do
- R11: Publishing a lane or workflow includes the choices but blanks the script paths, like the markdown paths (`withBlankPromptPaths`, `BOARD_LANE_COLUMNS`). A cloned script lane refuses to launch until someone enters a path. Get update keeps the local path
- R12: Leave default choices and blank script paths out of the shared-lane fingerprint. Otherwise the new columns make every published lane look edited
- R13: The control is a labelled group of three buttons with `aria-pressed`, a name and a tooltip each. Stop its clicks and key presses from toggling the surrounding `<summary>`, or place it outside the `<summary>`
- R14: The locked-workflow, Cancel and held-edit behavior of the markdown file fields applies to the control and path fields

## Acceptance criteria
- [ ] Both sections have the control, usable by keyboard, with a name and tooltip on each icon
- [ ] Using the control doesn't collapse or expand the section
- [ ] Existing lanes open on Agent in both sections and launch exactly as before
- [ ] Choices and paths survive a restart and switching back and forth. Cancel restores them
- [ ] A locked workflow locks the control and the path fields
- [ ] Every row of the launch table holds for terminal and headless Auto Run, and for Full auto
- [ ] A ticket script gets its variables and folder, including a title with quotes, `$()` and line breaks
- [ ] Exit 0 shows succeeded and other codes show failed, in a tab and headless, and neither moves the ticket
- [ ] Each refused launch shows its message and leaves no tab, worktree or run record
- [ ] None on both disables the lane's Auto Run button and says why
- [ ] A published script lane carries no path, and existing published lanes don't show as edited after upgrading
- [ ] A headless script can be stopped from its ticket

## Tests
- `moveRules`: the three choices, with and without a saved prompt
- Shared launch decision: all nine combinations, with and without tickets
- Command building: quoting, line breaks, `~`, and each refusal
- Exit markers: code 0, another code, no marker, and an agent marker
- Storage: defaults for old rows, round trip, publish and clone, unchanged fingerprint for a default lane
- `LaneSettingsModal`: switching, keyboard use, section stays put, locked, Cancel
- Manual, in a test window named for ticket #380: one passing and one failing script in Ghostty and headless, then close the window

## Out of scope
- Downloading scripts from a web address
- Writing or editing scripts in the app
- Script arguments and time limits
- Scripts on remote machines
- The Lead orchestrator's settings

## Assumptions
Not confirmed by the user. Work can go ahead on both, since either can change later without undoing the rest.
- "url path" in the request means a script file on this Mac, not a web address. The app's markdown file fields work the same way, and running downloaded code for every ticket is a security risk. Web addresses could be added later
- The script moves its own ticket. The request doesn't say who does. Moving it on exit 0 could be added later
