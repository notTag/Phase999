import type { SwimLane } from './tickets.js'
import { type BoardVariable, type LeadOrchestratorSettings, type ProjectBoard, getUnassignedLane } from './board.js'
import { isFullAuto, laneHasAgentWork, promptRules, rulesToPrompt, withGlobalRules } from './moveRules.js'
import { type Agent, type LaneMarkdownContext, type TicketTracker, agentShellCommand, filledMarkdownContext, filledStandingAnswersSection, fillTokens, fillVariables, findAgent, isUuid, NEXT_LANE_TOKENS, nextLaneTokenValues, NOTES_FOLDER_TOKENS, notesFolderMeaning, notesFolderReference, shellQuote, sqlStringLiteral, quotedTrackerDatabasePath, trackerCliCommand, trackerCliNotice, trackerDatabaseReference, withAdditionalContext, withDatabasePathReplaced } from './agents.js'
import { DEFAULT_HOLD_LANE_ID, defaultHoldLaneId } from './ticketWaits.js'
import { plural } from './github.js'
import { laneRunner } from './laneRunner.js'
import { type AskingSession, questionSection } from './questionPrompt.js'
import { isReleaseLane } from './release.js'
import { laneStartRefusal } from './startRequests.js'
import { ORCHESTRATOR_DEFAULT_PROMPT_VERSIONS } from './orchestratorDefaultPrompts.js'
import { type AutoRunLaunchEntry, type HeadlessOrchestratorLaunch, type TerminalTab, HEADLESS_AUTO_RUN_ID, tabSessionSuffix, ticketTabTitle } from './autoRun.js'

export const DEFAULT_ORCHESTRATOR_POLL_MINUTES = 2

export type OrchestratorPollSettings = Pick<SwimLane, 'orchestratorPollMinutes' | 'orchestratorPollActive'>

// Agents write the DB with sqlite3, so a stored 0, fraction or text must not
// reach the prompt as `sleep 0` / `sleep NaN`.
export const orchestratorPollMinutes = (lane: OrchestratorPollSettings): number => {
  const storedMinutes = lane.orchestratorPollMinutes ?? 0
  const isWholeMinutes = Number.isInteger(storedMinutes) && storedMinutes >= 1
  return isWholeMinutes ? storedMinutes : DEFAULT_ORCHESTRATOR_POLL_MINUTES
}

export const orchestratorPollActive = (lane: OrchestratorPollSettings): boolean => lane.orchestratorPollActive !== false

// Never polls (shown as ∞) sits below 1: stepping down from 1 stops polling
// and leaves the stored minutes alone; stepping up from off lands on 1.
export const steppedOrchestratorPoll = (lane: OrchestratorPollSettings, step: -1 | 1): OrchestratorPollSettings | undefined => {
  if (!orchestratorPollActive(lane)) {
    return step === 1 ? { orchestratorPollActive: true, orchestratorPollMinutes: 1 } : undefined
  }
  const steppedMinutes = orchestratorPollMinutes(lane) + step
  if (steppedMinutes < 1) return { orchestratorPollActive: false }
  return { orchestratorPollMinutes: steppedMinutes }
}

const ORCHESTRATOR_TAB_TITLE_PREFIX = 'AUTORUN-ORCHESTRATOR-'

const LEAD_ORCHESTRATOR_TAB_TITLE_PREFIX = 'AUTORUN-LEAD-ORCHESTRATOR'

const ORCHESTRATOR_TITLE_PREFIXES = [ORCHESTRATOR_TAB_TITLE_PREFIX, LEAD_ORCHESTRATOR_TAB_TITLE_PREFIX]

export const isOrchestratorTabTitle = (title: string | undefined): boolean =>
  ORCHESTRATOR_TITLE_PREFIXES.some((prefix) => title?.startsWith(prefix))

// main drops titles over 200 UTF-16 units; 100 code points stays under that
// even when every one is a surrogate pair.
const ORCHESTRATOR_TAB_TITLE_MAX_CODE_POINTS = 100

const PROJECT_FOLDER_MAX_CODE_POINTS = 30

const singleLine = (text: string): string => text.replace(/\p{Cc}/gu, ' ').trim()

const firstCodePoints = (text: string, count: number): string => Array.from(text).slice(0, count).join('')

const shortPathHash = (path: string): string => {
  let hash = 0x811c9dc5
  for (const character of path) {
    hash = Math.imul(hash ^ character.codePointAt(0)!, 0x01000193) >>> 0
  }
  return hash.toString(16).padStart(8, '0').slice(0, 6)
}

const projectTitleSuffix = (projectPath: string): string => {
  const pathSegments = projectPath.split('/').filter(Boolean)
  const lastSegment = pathSegments.at(-1) ?? ''
  const projectFolder = firstCodePoints(singleLine(lastSegment), PROJECT_FOLDER_MAX_CODE_POINTS)
  if (!projectFolder) return ''
  return ` · ${projectFolder}#${shortPathHash(projectPath)}`
}

export const orchestratorTabTitle = (lane: Pick<SwimLane, 'name'>, projectPath: string): string => {
  const laneSlug = singleLine(lane.name).toUpperCase().replace(/\s+/g, '-') || 'LANE'
  const projectSuffix = projectTitleSuffix(projectPath)
  const reservedCodePoints = Array.from(`${ORCHESTRATOR_TAB_TITLE_PREFIX}${projectSuffix}`).length
  const laneSlugRoom = ORCHESTRATOR_TAB_TITLE_MAX_CODE_POINTS - reservedCodePoints
  return `${ORCHESTRATOR_TAB_TITLE_PREFIX}${firstCodePoints(laneSlug, laneSlugRoom)}${projectSuffix}`
}

export const leadOrchestratorTabTitle = (projectPath: string): string =>
  `${LEAD_ORCHESTRATOR_TAB_TITLE_PREFIX}${projectTitleSuffix(projectPath)}`

export const orchestratorSessionName = (
  orchestratorAgent: Agent,
  lane: Pick<SwimLane, 'name'>,
  projectPath: string
): string | undefined => {
  if (!orchestratorAgent.sessionNameArgs?.length) return undefined
  return orchestratorTabTitle(lane, projectPath)
}

interface TerminalTabRecipes {
  listTabs: string
  closeTab: string
  focusCheck?: string
}

// <N> is the ticket number. Each listing prints every tab title in one line.
// Verified against each app's scripting dictionary. Warp has none: its tabs are
// found and closed through their agent's process instead (warpTabSection).
const TERMINAL_TAB_RECIPES: Record<string, TerminalTabRecipes> = {
  ghostty: {
    listTabs: `osascript -e 'tell application "Ghostty" to get name of every tab of every window'`,
    closeTab: [
      `osascript -e 'tell application "Ghostty"' -e 'repeat with w in windows' -e 'repeat with t in tabs of w'`,
      `-e 'if name of t is "<TAB>" then' -e 'close tab t' -e 'return' -e 'end if'`,
      `-e 'end repeat' -e 'end repeat' -e 'end tell'`
    ].join(' '),
    focusCheck: `osascript -e 'tell application "Ghostty" to if frontmost then get name of selected tab of front window'`
  },
  iterm2: {
    listTabs: `osascript -e 'tell application "iTerm" to get name of every session of every tab of every window'`,
    closeTab: [
      `osascript -e 'tell application "iTerm"' -e 'repeat with w in windows' -e 'repeat with t in tabs of w'`,
      `-e 'repeat with s in sessions of t' -e 'if name of s is "<TAB>" then' -e 'close s' -e 'return' -e 'end if'`,
      `-e 'end repeat' -e 'end repeat' -e 'end repeat' -e 'end tell'`
    ].join(' '),
    focusCheck: `osascript -e 'tell application "iTerm" to if frontmost then get name of current session of current window'`
  },
  // Terminal has no close verb for a tab: it is selected and closed with ⌘W.
  terminal: {
    listTabs: `osascript -e 'tell application "Terminal" to get custom title of every tab of every window'`,
    closeTab: [
      `osascript -e 'tell application "Terminal"' -e 'repeat with w in windows' -e 'repeat with t in tabs of w'`,
      `-e 'if custom title of t is "<TAB>" then' -e 'set selected of t to true' -e 'set index of w to 1' -e 'activate'`,
      `-e 'if custom title of selected tab of front window is not "<TAB>" then return'`,
      `-e 'tell application "System Events" to keystroke "w" using command down' -e 'return' -e 'end if'`,
      `-e 'end repeat' -e 'end repeat' -e 'end tell'`
    ].join(' ')
  }
}

const TAB_CLOSE_IDLE_SECONDS = 30

const IDLE_CHECK = `ioreg -c IOHIDSystem | awk '/HIDIdleTime/ {print int($NF/1e9); exit}'`

const FRONTMOST_APP_CHECK = 'lsappinfo info -only bundleid "$(lsappinfo front)"'

const typingGuard = (checks: string[], userMayBeTyping: string): string =>
  [
    'Before each close, make sure the user isn\'t typing in that tab. Seconds since the last key or mouse input on this Mac:',
    IDLE_CHECK,
    ...checks,
    `${userMayBeTyping}: don't close it this pass. A skipped close stays pending: run these checks again next pass (with no poll loop, the next time a ticket agent messages you), and list each tab still open in your summary as "#N tab left open: you were typing in it".`,
    'A check that errors counts as the user typing.'
  ].join('\n')

const focusedTabGuard = (terminalLabel: string, focusCheck: string): string =>
  typingGuard(
    [`Title of the focused tab, empty when ${terminalLabel} isn't the frontmost app:`, focusCheck],
    `If idle is under ${TAB_CLOSE_IDLE_SECONDS} seconds and that title is exactly this tab's title, the user may be typing in it`
  )

const FOCUS_STEALING_CLOSE_GUARD = [
  typingGuard([], `Closing brings the terminal to the front, so if idle is under ${TAB_CLOSE_IDLE_SECONDS} seconds`),
  'If the close leaves the tab open, the front tab changed under it: count it as a skipped close and don\'t rerun it this pass.'
].join('\n')

const WARP_CLOSE_GUARD = typingGuard(
  ['Bundle id of the frontmost app:', FRONTMOST_APP_CHECK],
  `Warp can't say which of its tabs is focused, so if idle is under ${TAB_CLOSE_IDLE_SECONDS} seconds and that output contains "dev.warp."`
)

export interface MachinePlacement {
  orchestratorHost?: string
  ticketHost?: string
}

export interface OrchestratorPromptContext extends TicketTracker {
  projectPath: string
  projectName?: string
  // Every lane a ticket can reach, the unassigned one included.
  lanes: SwimLane[]
  terminalId: string
  terminalLabel: string
  additionalContext?: LaneMarkdownContext
  lanesWithAgentFileText?: string[]
  placement?: MachinePlacement
  appDefaultPrompt: string
  globalRules?: string[]
  standingAnswers?: string[]
  ticketsRunScripts?: boolean
  variables?: BoardVariable[]
  launchedAt?: string
  wakesOnBackgroundCommand?: boolean
}

const THIS_MAC = 'this Mac'

const machineName = (host: string | undefined): string => host || THIS_MAC

export const ticketMachinesHost = (remoteHostLabels: (string | undefined)[]): string | undefined => {
  if (!remoteHostLabels.some(Boolean)) return undefined
  const machineNames = new Set(remoteHostLabels.map(machineName))
  return [...machineNames].join(', ')
}

const orchestratorIsRemote = (placement: MachinePlacement | undefined): boolean => Boolean(placement?.orchestratorHost)

export const isLocalPlacement = (placement: MachinePlacement | undefined): boolean =>
  !placement?.orchestratorHost && !placement?.ticketHost

const reachableFromOrchestrator = (placement: MachinePlacement | undefined): string =>
  orchestratorIsRemote(placement) ? `not reachable from ${placement?.orchestratorHost}` : 'reachable'

const yesNo = (fact: boolean): string => (fact ? 'yes' : 'no')

export const placementFacts = (placement: MachinePlacement | undefined, terminalLabel: string, cliPath?: string): string => {
  const orchestratorMachine = machineName(placement?.orchestratorHost)
  const ticketMachine = machineName(placement?.ticketHost)
  const sharesMachine = orchestratorMachine === ticketMachine
  const ticketsAreLocal = !placement?.ticketHost
  const trackerName = cliPath ? "Ticket tracker (its CLI, on the user's Mac)" : "Ticket DB (sqlite at the app's path)"
  const writtenTracker = cliPath ? 'to the ticket tracker' : 'the ticket DB'
  return [
    `Orchestrator machine: ${orchestratorMachine}`,
    `Ticket agents machine: ${ticketMachine}`,
    `${trackerName}: ${reachableFromOrchestrator(placement)}`,
    `Ticket agents can message you: ${yesNo(sharesMachine)}`,
    `Tab list/close in ${terminalLabel}: ${reachableFromOrchestrator(placement)}`,
    `Ticket agents can write ${writtenTracker}: ${yesNo(ticketsAreLocal)}`
  ].join('\n')
}

export const boardLanesWithUnassigned = (board: ProjectBoard): SwimLane[] => [...board.lanes, getUnassignedLane(board)]

export const orchestratorPromptContext = (
  board: ProjectBoard,
  projectPath: string,
  terminal: { id: string; label: string },
  appDefaultPrompt: string,
  tracker: TicketTracker = {}
): OrchestratorPromptContext => ({
  projectPath,
  lanes: boardLanesWithUnassigned(board),
  terminalId: terminal.id,
  terminalLabel: terminal.label,
  databasePath: tracker.databasePath,
  cliPath: tracker.cliPath,
  notesRoot: tracker.notesRoot,
  appDefaultPrompt,
  globalRules: board.globalOrchestratorRules,
  standingAnswers: board.standingAnswers,
  variables: board.variables
})

// Warp tabs exit with their agent (`; exit`, warpTabConfigToml), so ending the
// agent closes the tab. The session id is a UUID, unique across projects and
// lanes, so no title or ticket number can match the wrong agent. The regex
// form keeps pgrep from matching the shell that runs it, whose argv holds the
// pattern rather than the plain `--session-id <uuid>`.
// An agent without session args (anything but Claude Code) can't be found in
// Warp, so its ticket keeps the old hands-off rule.
const WARP_NO_SESSION_NOTE = ' — no session id: report its agent as unknown and tell the user to close its tab by hand'

const FOLLOWED_TICKETS_PLACEHOLDER = '<FOLLOWED>'

const startedInLane = (laneId: string): string => `json_extract(agent_run_json, '$.laneId') = ${sqlStringLiteral(laneId)}`

const laneTicketsWhere = (projectPath: string, laneId: string, belongsToLane: string): string => {
  const watchedInLane = `(lane_id = ${sqlStringLiteral(laneId)} AND ${belongsToLane})`
  return `WHERE project_path = ${sqlStringLiteral(projectPath)} AND (${watchedInLane} OR number IN (${FOLLOWED_TICKETS_PLACEHOLDER}));`
}

const watchedTicketsWhere = (projectPath: string, laneId: string): string => {
  const startedOrMerged = `(${startedInLane(laneId)} OR pull_request_state = 'merged')`
  const belongsToLane = isReleaseLane(laneId) ? startedOrMerged : startedInLane(laneId)
  return laneTicketsWhere(projectPath, laneId, belongsToLane)
}

const watchedTicketsSqlQuery = (context: OrchestratorPromptContext, laneId: string, columns: string): string => {
  const sql = [`SELECT ${columns} FROM tickets`, watchedTicketsWhere(context.projectPath, laneId)].join(' ')
  return `sqlite3 -readonly ${quotedTrackerDatabasePath(context.databasePath)} ${shellQuote(sql)}`
}

const NO_FOLLOWED_TICKETS_NOTE = `With no followed tickets, leave out --numbers '${FOLLOWED_TICKETS_PLACEHOLDER}'.`

const RELEASE_LANE_CLI_NOTE =
  'That command misses merged tickets whose agent never ran here. This one lists every ticket in this lane; from it, add only those whose pullRequestState is merged:'

const watchedTicketsCliQuery = (cliPath: string, projectPath: string, laneId: string, fields: string): string => {
  const watchedOptions = { 'watch-lane': laneId, numbers: FOLLOWED_TICKETS_PLACEHOLDER, fields }
  const watchedLines = [trackerCliCommand(cliPath, 'ticket list', projectPath, watchedOptions), NO_FOLLOWED_TICKETS_NOTE]
  if (!isReleaseLane(laneId)) return watchedLines.join('\n')
  const laneOptions = { lane: laneId, fields: `${fields},pullRequestState` }
  return [...watchedLines, RELEASE_LANE_CLI_NOTE, trackerCliCommand(cliPath, 'ticket list', projectPath, laneOptions)].join('\n')
}

const watchedTicketsQuery = (
  context: OrchestratorPromptContext,
  laneId: string,
  { columns, fields }: { columns: string; fields: string }
): string =>
  context.cliPath
    ? watchedTicketsCliQuery(context.cliPath, context.projectPath, laneId, fields)
    : watchedTicketsSqlQuery(context, laneId, columns)

const MERGED_WITHOUT_RUN_NOTE =
  'This lane also lists merged tickets whose agent never ran here. They have no tab or running agent, and that alone is never a reason to report them as needing the user.'

const warpTabSection = (context: OrchestratorPromptContext, laneId: string): string => {
  const handoffQuery = watchedTicketsQuery(context, laneId, {
    columns: "number, id, json_extract(agent_run_json, '$.laneId'), json_extract(agent_run_json, '$.sessionId')",
    fields: 'number,id,agentRun.laneId,agentRun.sessionId'
  })
  return [
    'Warp tabs are found by their agent\'s session id, not by tab title. Each ticket tab closes itself when its agent exits.',
    'This lane\'s session id is the "session <uuid>" on the ticket\'s line above. A handoff tab\'s session id (number, ticket id, lane id, session id; use it only when that lane id is not this lane). Each new handoff overwrites the last one\'s, so note every handoff session id the first time you see it:',
    handoffQuery,
    '',
    'A ticket\'s agent is running while exactly one pid matches its session id (replace <SESSION> with it):',
    "pgrep -f -- '--(session-id|resume) <SESSION>'",
    '',
    WARP_CLOSE_GUARD,
    '',
    'Close this lane\'s tab once the ticket has left this lane, and its handoff tabs only once the ticket is done; skip any session id more than one pid matches. Close by ending its agent, then rerun the check until no pid matches:',
    'kill -TERM <pid>'
  ].join('\n')
}

const headlessSection = (context: OrchestratorPromptContext, laneId: string): string => {
  const runStatusQuery = watchedTicketsQuery(context, laneId, {
    columns: "number, id, lane_id, json_extract(agent_run_json, '$.laneId'), json_extract(agent_run_json, '$.status'), json_extract(agent_run_json, '$.startedAt')",
    fields: 'number,id,laneId,agentRun.laneId,agentRun.status,agentRun.startedAt'
  })
  return [
    'Headless run: there are no tabs. Each ticket agent runs in the background under the session name listed above, and SendMessage reaches it only while it runs.',
    "A ticket's agent is running while its run's lane id is this lane and its status is running (number, ticket id, lane id, run lane id, run status, run start time):",
    runStatusQuery,
    'Wherever these instructions mention tabs: never close one, there are none.',
    '"Its tab is gone while it is still in this lane" means its run status is not running while it is still in this lane.',
    'Ignore any rule to keep your own tab open or never exit: you run in the background and stay reachable after your turn ends.',
    'Once no ticket is left in this lane and every followed ticket is done, print the final summary and end your turn.'
  ].join('\n')
}

const tabSection = (context: OrchestratorPromptContext, laneId: string): string => {
  if (context.terminalId === HEADLESS_AUTO_RUN_ID) return headlessSection(context, laneId)
  if (orchestratorIsRemote(context.placement)) {
    return `Tabs open in ${context.terminalLabel} on the user's Mac: ${reachableFromOrchestrator(context.placement)}`
  }
  if (context.terminalId === 'warp') return warpTabSection(context, laneId)
  const recipes = TERMINAL_TAB_RECIPES[context.terminalId]
  if (!recipes) {
    return [
      `${context.terminalLabel} cannot be queried or scripted: report every agent as "unknown",`,
      'and when a ticket is done tell the user to close its tab by hand.'
    ].join('\n')
  }
  return [
    `Open tab titles in ${context.terminalLabel}:`,
    recipes.listTabs,
    'A ticket\'s agent is running while a tab with exactly its tab title (listed above, or for a ticket that arrived later the tab_title the ticket query shows) exists. Full auto handoffs',
    'open new tabs titled with the later lane and a new session id; only the title listed above counts. Match the whole title: other projects reuse ticket numbers.',
    'A ticket\'s handoff tabs: open tabs titled with a handoff tab listed above, or that title followed by " · " and an 8-character session id, plus any tab_title the ticket query shows and any tab title its agents report to you. Close each by the exact title the tab list shows.',
    '',
    recipes.focusCheck ? focusedTabGuard(context.terminalLabel, recipes.focusCheck) : FOCUS_STEALING_CLOSE_GUARD,
    '',
    'Close this lane\'s tab once the ticket has left this lane, and its handoff tabs only once the ticket is done; skip any title more than one open tab matches (replace <TAB> with its tab title escaped in this order: \\ as \\\\, then " as \\", then \' as \'\\\'\', so a "b" \\c becomes a \\"b\\" \\\\c; rerun until it is gone):',
    recipes.closeTab
  ].join('\n')
}

// User text may tune the Loop (which tabs to close) but the
// report-only rule guards a DB shared with the app, and closing a tab
// before its ticket leaves the lane strands a running run (#106), so both win.
const LANE_INSTRUCTIONS_PRECEDENCE =
  'These override the Loop above (e.g. which tabs to close), but never the report-only rule or the rule to close a tab only after its ticket has left this lane.'

const sectionWithHeading = (heading: string, orchestratorPrompt: string | undefined): string => {
  const laneInstructions = orchestratorPrompt?.trim() ?? ''
  if (!laneInstructions) return ''
  return [heading, laneInstructions].join('\n')
}

export const laneInstructionsSection = (orchestratorPrompt: string | undefined): string =>
  sectionWithHeading(`- Lane instructions:\n  ${LANE_INSTRUCTIONS_PRECEDENCE}`, orchestratorPrompt)

const legacyLaneInstructionsSection = (orchestratorPrompt: string | undefined): string =>
  sectionWithHeading(`Lane instructions\n${LANE_INSTRUCTIONS_PRECEDENCE}`, orchestratorPrompt)

export const ORCHESTRATOR_PROMPT_TOKENS = {
  tickets: '{{tickets}}',
  ticketNumbers: '{{ticket_numbers}}',
  ticketIds: '{{ticket_ids}}',
  lanes: '{{lanes}}',
  terminal: '{{terminal}}',
  laneName: '{{lane_name}}',
  laneId: '{{lane_id}}',
  orchestratorName: '{{orchestrator_name}}',
  pollStep: '{{poll_step}}',
  databasePath: '{{database_path}}',
  machine: '{{machine}}',
  projectPath: '{{project_path}}',
  projectName: '{{project_name}}',
  ...NOTES_FOLDER_TOKENS,
  ticketState: '{{ticket_state}}',
  laneInstructions: '{{lane_instructions}}',
  ...NEXT_LANE_TOKENS
} as const

type OrchestratorPromptParts = Record<keyof typeof ORCHESTRATOR_PROMPT_TOKENS, string>

// Without these the orchestrator has nothing to watch.
const REQUIRED_ORCHESTRATOR_TOKENS: readonly string[] = [
  ORCHESTRATOR_PROMPT_TOKENS.tickets,
  ORCHESTRATOR_PROMPT_TOKENS.ticketNumbers
]

// Typed by token key, so a new token fails typecheck until it has a meaning.
const ORCHESTRATOR_TOKEN_MEANINGS: Record<keyof typeof ORCHESTRATOR_PROMPT_TOKENS, string> = {
  tickets: 'one line per launched ticket: number, title, ticket id, tab, branch, handoff tabs',
  ticketNumbers: 'comma-separated ticket numbers, e.g. for SQL IN (…)',
  ticketIds: 'comma-separated quoted ticket ids, e.g. for SQL IN (…); unique across projects, unlike numbers',
  lanes: 'board lanes: id — name — agent work yes/no',
  terminal: "the lane's Auto Run terminal tab section (list/close recipes)",
  laneName: "this lane's name",
  laneId: "this lane's id",
  orchestratorName: "this lane and board's orchestrator session name, e.g. for a ListAgents duplicate check",
  pollStep: "Loop step 1, from the lane's Orchestrator poll setting",
  databasePath: "the shell-quoted path of the app's SQLite database, or a note in its place when that file isn't live or can't be reached",
  machine: 'where the orchestrator and ticket agents run, and what each can reach (facts only)',
  projectPath: "the board's project path, also its project id",
  projectName: "the board's project name",
  notesFolder: notesFolderMeaning('orchestrator'),
  ticketState: "the Ticket state section: the read-only command that lists the watched tickets, or a note when the orchestrator's machine can't reach them",
  laneInstructions: "the lane's older Lane instructions section, empty when it has none",
  nextLane: "this lane's Next Lane name (none if unset)",
  nextLaneId: "this lane's Next Lane id (none if unset)"
}

const ORCHESTRATOR_TOKEN_KEYS = Object.keys(ORCHESTRATOR_PROMPT_TOKENS) as (keyof typeof ORCHESTRATOR_PROMPT_TOKENS)[]

// The "Variables:" block for the Orchestrator prompt ⓘ tip (#112).
export const orchestratorPromptTokenHelp = (): string => {
  const tokenLines = ORCHESTRATOR_TOKEN_KEYS.map((key) => {
    const token = ORCHESTRATOR_PROMPT_TOKENS[key]
    const requiredMark = REQUIRED_ORCHESTRATOR_TOKENS.includes(token) ? ' (required)' : ''
    return `${token}: ${ORCHESTRATOR_TOKEN_MEANINGS[key]}${requiredMark}`
  })
  return ['Variables:', ...tokenLines].join('\n')
}

const ticketStateQuery = (where: string, quotedDatabasePath: string, extraColumns: string[] = []): string => {
  const selectedExtraColumns = extraColumns.map((column) => `${column}, `).join('')
  const ticketSql = [
    "SELECT number, id, title, lane_id, branch_name, pull_request_url, json_extract(agent_run_json, '$.tabTitle') AS tab_title, " +
      `${selectedExtraColumns}description FROM tickets`,
    where
  ].join(' ')
  const ticketQuery = `sqlite3 -readonly ${quotedDatabasePath} ${shellQuote(ticketSql)}`
  return ['Ticket state (read-only):', ticketQuery].join('\n')
}

export const ticketStateSection = (
  laneId: string,
  projectPath: string,
  quotedDatabasePath: string,
  placement?: MachinePlacement,
  extraColumns: string[] = []
): string => {
  if (orchestratorIsRemote(placement)) return `Ticket state: ${reachableFromOrchestrator(placement)}`
  const ticketState = ticketStateQuery(watchedTicketsWhere(projectPath, laneId), quotedDatabasePath, extraColumns)
  return isReleaseLane(laneId) ? [ticketState, MERGED_WITHOUT_RUN_NOTE].join('\n') : ticketState
}

const heldTicketsRule = (waitsFor: string, holdLane: string, lanes: SwimLane[]): string =>
  `Held tickets: a ticket whose ${waitsFor} is set doesn't start in its ${holdLane} lane (no value means ${defaultHoldLaneId(lanes) ?? DEFAULT_HOLD_LANE_ID}) or any later lane. It has no agent there on purpose. The app starts it once the tickets it waits for are finished, so don't report it as missing an agent, start it, or ask the user to move it.`

const CLI_FIELD_NAMES_NOTE =
  'Other steps may use the database names for these fields: laneId is lane_id, branchName is branch_name, pullRequestUrl is pull_request_url and agentRun.tabTitle is tab_title.'

const cliTicketState = (cliPath: string, projectPath: string, laneId: string, lanes: SwimLane[]): string => {
  const fields = 'number,id,title,laneId,branchName,pullRequestUrl,agentRun.tabTitle,version,waitsFor,holdLaneId,startRequest,startRefusal,description'
  const stateLines = ['Ticket state (read-only):', watchedTicketsCliQuery(cliPath, projectPath, laneId, fields), CLI_FIELD_NAMES_NOTE]
  const releaseLines = isReleaseLane(laneId) ? [MERGED_WITHOUT_RUN_NOTE] : []
  return [...stateLines, ...releaseLines, heldTicketsRule('waitsFor', 'holdLaneId', lanes)].join('\n')
}

const ticketStateWithWaits = (laneId: string, { projectPath, placement, databasePath, cliPath, lanes }: OrchestratorPromptContext): string => {
  if (cliPath && !orchestratorIsRemote(placement)) return cliTicketState(cliPath, projectPath, laneId, lanes)
  const extraColumns = ['version', 'waits_for_json', 'hold_lane_id', 'start_request_json', 'start_refusal_json']
  const ticketState = ticketStateSection(laneId, projectPath, quotedTrackerDatabasePath(databasePath), placement, extraColumns)
  return orchestratorIsRemote(placement) ? ticketState : [ticketState, heldTicketsRule('waits_for_json', 'hold_lane_id', lanes)].join('\n')
}

const orchestratorDatabaseReference = (context: OrchestratorPromptContext): string =>
  orchestratorIsRemote(context.placement)
    ? `<ticket DB ${reachableFromOrchestrator(context.placement)}>`
    : trackerDatabaseReference(context)

const orchestratorTrackerNotice = (context: OrchestratorPromptContext): string =>
  orchestratorIsRemote(context.placement) ? '' : trackerCliNotice(context)

const orchestratorPollStep = (lane: SwimLane): string => {
  if (!orchestratorPollActive(lane)) {
    return [
      '1. On start, gather the state above once. Then do not poll, sleep, loop or schedule wake-ups: end your turn and wait.',
      '   Gather the state again only when a message from a ticket agent arrives.'
    ].join('\n')
  }
  const pollMinutes = orchestratorPollMinutes(lane)
  const pollSeconds = pollMinutes * 60
  return `1. On start, then every ${pollMinutes} minutes (sleep ${pollSeconds}), gather the state above.`
}

const orchestratorPromptParts = (
  lane: SwimLane,
  entries: AutoRunLaunchEntry[],
  context: OrchestratorPromptContext
): OrchestratorPromptParts => {
  // Warp is watched by the full session id (warpTabSection); isUuid keeps
  // anything else out of the shell recipe it is pasted into. Other terminals
  // match tab titles, which carry only the short suffix.
  const watchesSessions = context.terminalId === 'warp'
  const sessionPartFor = (sessionId: string | undefined): string => {
    if (context.ticketsRunScripts) return ''
    if (watchesSessions) return isUuid(sessionId) ? ` — session ${sessionId}` : WARP_NO_SESSION_NOTE
    return sessionId ? ` — session ${tabSessionSuffix(sessionId)}` : ''
  }
  const agentFileLaneIds = new Set(context.lanesWithAgentFileText ?? [])
  const boardLaneHasAgentWork = (boardLane: SwimLane) => laneHasAgentWork(boardLane, agentFileLaneIds.has(boardLane.id))
  const runPlaceWord = context.terminalId === HEADLESS_AUTO_RUN_ID ? 'session' : 'tab'
  const ticketLines = entries.map(({ ticket, launch, sessionId }) => {
    const tabTitle = launch.title ?? `#${launch.number}`
    const line = `- #${launch.number} ${ticket.title} — id ${ticket.id}${sessionPartFor(sessionId)} — ${runPlaceWord} "${tabTitle}" — branch ${launch.branchName}`
    // ponytail: every agent lane, not the exact handoff path; closing an absent tab is a no-op.
    const handoffTitles = context.lanes
      .filter((boardLane) => isFullAuto(ticket, boardLane) && boardLaneHasAgentWork(boardLane))
      .map((boardLane) => ticketTabTitle(ticket, boardLane))
      // A handoff's session id is picked at handoff, so only the part before " · <id>" is predictable (#124).
      .filter((title) => title !== tabTitle && !tabTitle.startsWith(`${title} · `))
    if (handoffTitles.length === 0) return line
    const quotedHandoffTitles = handoffTitles.map((title) => `"${title}"`).join(', ')
    return `${line} — handoff tabs ${quotedHandoffTitles}`
  })
  const laneLines = context.lanes.map(
    (boardLane) => `- ${boardLane.id} — ${boardLane.name} — agent work: ${boardLaneHasAgentWork(boardLane) ? 'yes' : 'no'}`
  )
  const ticketNumbers = entries.map(({ launch }) => launch.number).join(', ')
  const ticketIds = entries.map(({ ticket }) => sqlStringLiteral(ticket.id)).join(', ')
  return {
    tickets: ticketLines.join('\n'),
    ticketNumbers,
    ticketIds,
    lanes: laneLines.join('\n'),
    terminal: tabSection(context, lane.id),
    laneName: lane.name,
    laneId: lane.id,
    orchestratorName: orchestratorTabTitle(lane, context.projectPath),
    pollStep: orchestratorPollStep(lane),
    databasePath: orchestratorDatabaseReference(context),
    machine: placementFacts(context.placement, context.terminalLabel, context.cliPath),
    projectPath: context.projectPath,
    projectName: context.projectName || context.projectPath,
    notesFolder: notesFolderReference(context.notesRoot, context.projectPath, orchestratorIsRemote(context.placement)),
    ticketState: ticketStateWithWaits(lane.id, context),
    laneInstructions: laneInstructionsSection(lane.orchestratorPrompt),
    ...nextLaneTokenValues(lane.nextLaneId, context.lanes)
  }
}

const replacedToken = (text: string, token: string, value: string): string => text.split(token).join(value)

const withDatabasePathToken = (savedPrompt: string): string =>
  withDatabasePathReplaced(savedPrompt, ORCHESTRATOR_PROMPT_TOKENS.databasePath)

const nonBlankPrompt = (prompt: string | undefined): string => (prompt?.trim() ? prompt : '')

export const laneUsesAppDefaultPrompt = (lane: SwimLane): boolean => !nonBlankPrompt(lane.currentAgentOrchestratorPrompt)

export const withLaneInstructionsInlined = (prompt: string, lane: SwimLane): string =>
  fillTokens(
    prompt,
    { laneInstructions: ORCHESTRATOR_PROMPT_TOKENS.laneInstructions },
    { laneInstructions: laneInstructionsSection(lane.orchestratorPrompt) }
  )

export const withLaneInstructionsFolded = (prompt: string, lane: SwimLane): string => {
  const section = laneInstructionsSection(lane.orchestratorPrompt)
  if (!section) return prompt
  const inlinedPrompt = withLaneInstructionsInlined(prompt, lane)
  if (inlinedPrompt !== prompt) return inlinedPrompt
  return [prompt.trimEnd(), section].join('\n\n')
}

export const laneOrchestratorPrompt = (lane: SwimLane, appDefaultPrompt: string): string => {
  const savedPrompt = nonBlankPrompt(lane.currentAgentOrchestratorPrompt) || appDefaultPrompt
  return withLaneInstructionsFolded(savedPrompt, lane)
}

const matchesAppDefault = (text: string, appDefaultPrompt: string): boolean => {
  const trimmedText = text.trim()
  const appDefaultAsRules = rulesToPrompt(promptRules(appDefaultPrompt))
  return trimmedText === appDefaultPrompt.trim() || trimmedText === appDefaultAsRules.trim()
}

export const orchestratorPromptPatch = (
  text: string,
  appDefaultPrompt: string
): Pick<SwimLane, 'currentAgentOrchestratorPrompt' | 'orchestratorPrompt'> => {
  const followsAppDefault = !text.trim() || matchesAppDefault(text, appDefaultPrompt)
  return { currentAgentOrchestratorPrompt: followsAppDefault ? '' : text, orchestratorPrompt: '' }
}

export const legacyLaneTemplate = (laneId: string, projectPath: string, laneInstructions: string): string => {
  const firstTemplate = ORCHESTRATOR_DEFAULT_PROMPT_VERSIONS[0]
  const startedTicketsWhere = laneTicketsWhere(projectPath, laneId, startedInLane(laneId))
  const localTicketState = ticketStateQuery(startedTicketsWhere, ORCHESTRATOR_PROMPT_TOKENS.databasePath)
  const withProjectPath = replacedToken(firstTemplate, ORCHESTRATOR_PROMPT_TOKENS.projectPath, projectPath)
  const withTicketState = replacedToken(withProjectPath, ORCHESTRATOR_PROMPT_TOKENS.ticketState, localTicketState)
  const withLaneInstructions = replacedToken(withTicketState, ORCHESTRATOR_PROMPT_TOKENS.laneInstructions, legacyLaneInstructionsSection(laneInstructions))
  return withLaneInstructions.trim()
}

export const legacySavedDefaultIsTemplate = (savedDefault: string, laneId: string, projectPath: string, laneInstructions: string): boolean =>
  withDatabasePathToken(savedDefault).trim() === legacyLaneTemplate(laneId, projectPath, laneInstructions)

export const orchestratorPromptMissingTokens = (text: string): string[] =>
  REQUIRED_ORCHESTRATOR_TOKENS.filter((token) => !text.toLowerCase().includes(token))

const withoutEmptyTokenGaps = (prompt: string): string => prompt.replace(/\n{3,}/g, '\n\n').trimEnd()

const filledSavedPrompt = (
  savedPrompt: string,
  parts: OrchestratorPromptParts,
  context: OrchestratorPromptContext
): string => {
  const tokenizedPrompt = withDatabasePathToken(savedPrompt)
  const filledPrompt = withoutEmptyTokenGaps(fillTokens(tokenizedPrompt, ORCHESTRATOR_PROMPT_TOKENS, parts, context.variables))
  const placesItsOwnFacts = savedPrompt.toLowerCase().includes(ORCHESTRATOR_PROMPT_TOKENS.machine)
  if (placesItsOwnFacts || isLocalPlacement(context.placement)) return filledPrompt
  return [filledPrompt, parts.machine].join('\n\n')
}

const projectIdentityLines = (parts: OrchestratorPromptParts): string =>
  [`Project: ${parts.projectName}`, `Project id: ${parts.projectPath}`].join('\n')

const withTrackerNotice = (identityLines: string, context: OrchestratorPromptContext): string =>
  [identityLines, orchestratorTrackerNotice(context)].filter(Boolean).join('\n')

const ticketScriptsSection = (context: OrchestratorPromptContext, lane: SwimLane): string => {
  if (!context.ticketsRunScripts) return ''
  const resultQuery = watchedTicketsQuery(context, lane.id, {
    columns: "number, id, lane_id, json_extract(agent_run_json, '$.status'), json_extract(agent_run_json, '$.exitCode'), json_extract(agent_run_json, '$.startedAt')",
    fields: 'number,id,laneId,agentRun.status,agentRun.exitCode,agentRun.startedAt'
  })
  const resultSource = context.cliPath ? 'agentRun' : 'agent_run_json'
  return [
    "Ticket scripts (from the app; overrides what the prompt above says about this lane's ticket agents):",
    "This lane's tickets are run by scripts, not agents. The scripts send no messages and can't receive any, so never wait for one.",
    `Read each result from ${resultSource} (number, ticket id, lane id, run status, exit code, run start time). The app records it within about a minute of the script ending: succeeded is exit code 0, failed is any other code, interrupted means it was stopped or its tab was closed.`,
    resultQuery,
    'Each script moves its own ticket. A succeeded run whose ticket is still in this lane was left there by the script: report it to the user.'
  ].join('\n')
}

const STILL_WAITING_RULE =
  'If a listed ticket is still waiting 15 minutes after the last listed ticket started, tell the user: it may have been taken out of the queue.'

const headlessStartQueueSection = (launchedAt = 'this orchestrator did'): string =>
  [
    'Waiting to start (from the app; overrides what the prompt above says about a run that is missing):',
    'The app starts agents a few at a time, so a ticket listed above may start later.',
    `Until it starts, the run status query shows no run for it, or a run that started before ${launchedAt}, and its session can't be messaged. Report it as "waiting to start". It is not a dead agent and doesn't need the user.`,
    STILL_WAITING_RULE
  ].join('\n')

const startQueueSection = ({ terminalId, launchedAt }: OrchestratorPromptContext): string => {
  if (terminalId === HEADLESS_AUTO_RUN_ID) return headlessStartQueueSection(launchedAt)
  const otherRun = terminalId === 'warp' ? 'another session id' : 'another tab title'
  return [
    'Waiting to start (from the app; overrides what the prompt above says about a missing tab):',
    'The app starts agents a few at a time, so a ticket listed above may start later.',
    `Until it starts, the ticket query leaves it out, shows no run for it, or shows a run with ${otherRun} than the one listed. Report it as "waiting to start". Its missing tab is not a dead agent and doesn't need the user.`,
    STILL_WAITING_RULE
  ].join('\n')
}

interface StartRequestStore {
  listCommand: string
  listNotes: string[]
  requestCommand: string
  requestNotes: string[]
  heldRule: string
  fullAutoReason: string
  restoredRule: string
  takenOutRule: string
}

const restoredTicketsRule = (isParked: string): string =>
  `Restored tickets: a ticket ${isParked} came back from the trash, and nobody has moved it or started an agent on it since. The app doesn't start or move it by itself. Never ask for one unless the user or the Lead orchestrator asked you to start it. Full auto, following it, or a wait that ended is not a reason.`

const takenOutTicketsRule = (refusalField: string): string =>
  `Taken out by the user: a ticket whose ${refusalField} names this lane and says the user took it out of the start queue has no agent on purpose. Never ask for it unless the user asked you to start it, or the Lead orchestrator says the user did. Full auto, following it, or the Lead orchestrator asking on its own is not a reason. If the Lead orchestrator asks without saying whether the user did, tell it the user took the ticket out and ask it. If you reported it as "waiting to start", report that the user took it out instead, unless it was queued again since.`

const sqlStartRequestStore = (context: OrchestratorPromptContext, laneId: string): StartRequestStore => {
  const quotedDatabasePath = quotedTrackerDatabasePath(context.databasePath)
  const quotedLaneId = sqlStringLiteral(laneId)
  const runLaneId = "json_extract(agent_run_json, '$.laneId')"
  const openWithoutRunHere = `(${runLaneId} IS NOT ${quotedLaneId} AND closed_at IS NULL)`
  const hasRequestOrRefusal = 'start_request_json IS NOT NULL OR start_refusal_json IS NOT NULL'
  const laneFullAuto = '(SELECT full_auto FROM swim_lanes WHERE project_path = tickets.project_path AND id = tickets.lane_id)'
  const movedSinceRestore = 'EXISTS (SELECT 1 FROM ticket_lane_visits WHERE ticket_id = tickets.id AND left_at IS NULL AND entered_at > restored_at)'
  const ranSinceRestore = "coalesce(json_extract(agent_run_json, '$.startedAt') > restored_at, 0)"
  const parkedAfterRestore = `(restored_at IS NOT NULL AND NOT ${movedSinceRestore} AND NOT ${ranSinceRestore})`
  const listSql = [
    `SELECT number, id, title, full_auto, ${laneFullAuto} AS lane_full_auto, ${runLaneId} AS run_lane_id, waits_for_json, hold_lane_id, start_request_json, start_refusal_json, ${parkedAfterRestore} AS parked_after_restore`,
    `FROM tickets WHERE project_path = ${sqlStringLiteral(context.projectPath)} AND lane_id = ${quotedLaneId}`,
    `AND (${openWithoutRunHere} OR ${hasRequestOrRefusal} OR ${parkedAfterRestore});`
  ].join(' ')
  const requestSql = [
    "UPDATE tickets SET start_request_json = json_object('id', lower(hex(randomblob(16))), 'laneId', lane_id),",
    "start_refusal_json = NULL, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')",
    `WHERE id = '<TICKET_ID>' AND lane_id = ${quotedLaneId} RETURNING number, start_request_json;`
  ].join(' ')
  return {
    listCommand: `sqlite3 -readonly ${quotedDatabasePath} ${shellQuote(listSql)}`,
    listNotes: [],
    requestCommand: `sqlite3 ${quotedDatabasePath} ${shellQuote(requestSql)}`,
    requestNotes: ['If it prints nothing, the ticket has left this lane and nothing was requested.'],
    heldRule: heldTicketsRule('waits_for_json', 'hold_lane_id', context.lanes),
    fullAutoReason: '- Its full_auto and lane_full_auto are both 1 in the list.',
    restoredRule: restoredTicketsRule('whose parked_after_restore is 1 in the list'),
    takenOutRule: takenOutTicketsRule('start_refusal_json')
  }
}

const cliStartRequestStore = (cliPath: string, projectPath: string, laneId: string, lanes: SwimLane[]): StartRequestStore => {
  const fields = 'number,id,title,fullAuto,agentRun.laneId,agentRun.startedAt,waitsFor,holdLaneId,startRequest,startRefusal,restoredAt,laneVisits'
  const laneFullAutoCommand = trackerCliCommand(cliPath, 'lanes list', projectPath, { lane: laneId, fields: 'id,fullAuto' })
  return {
    listCommand: trackerCliCommand(cliPath, 'ticket list', projectPath, { lane: laneId, fields }),
    listNotes: [
      `That command lists the whole lane. Ignore a ticket whose agentRun.laneId is ${laneId}, unless it has a startRequest or a startRefusal, or is a restored ticket as described below. It can't show whether a ticket is closed.`
    ],
    requestCommand: trackerCliCommand(cliPath, 'ticket update <N>', projectPath, { 'request-start': laneId }),
    requestNotes: [],
    heldRule: heldTicketsRule('waitsFor', 'holdLaneId', lanes),
    fullAutoReason: `- Its fullAuto is true, and so is the lane's. Check the lane first: ${laneFullAutoCommand}`,
    restoredRule: restoredTicketsRule(
      "with a restoredAt, whose open laneVisits entry (the one with no leftAt) has an enteredAt no later than that, and whose agentRun.startedAt, if any, isn't later either,"
    ),
    takenOutRule: takenOutTicketsRule('startRefusal')
  }
}

const START_REQUEST_HEADING =
  'Agent start requests (from the app; overrides what the prompt above says about never writing to the ticket database or editing tickets, ignoring tickets that are not listed, and asking the user to start an agent):'

const RELEASE_LANE_START_RULE = [
  'Agent starts in this lane (from the app):',
  'Releases are started from this lane, and only by the user. Never start a release, and never request an agent start for a ticket in this lane.'
].join('\n')

const startRequestReasons = (lane: SwimLane, fullAutoReason: string): string[] => [
  '- You follow it.',
  ...(lane.fullAuto ? [fullAutoReason] : []),
  '- The user or the Lead orchestrator asked you to start it.'
]

const canRequestStarts = (lane: SwimLane, context: OrchestratorPromptContext): boolean => {
  if (orchestratorIsRemote(context.placement)) return false
  if (context.terminalId === HEADLESS_AUTO_RUN_ID || context.ticketsRunScripts) return false
  const agentFileHasText = context.lanesWithAgentFileText?.includes(lane.id) ?? false
  return laneStartRefusal(lane, agentFileHasText) === undefined
}

const startRequestSection = (context: OrchestratorPromptContext, lane: SwimLane): string => {
  if (!canRequestStarts(lane, context)) return ''
  if (isReleaseLane(lane.id)) return RELEASE_LANE_START_RULE
  const store = context.cliPath
    ? cliStartRequestStore(context.cliPath, context.projectPath, lane.id, context.lanes)
    : sqlStartRequestStore(context, lane.id)
  return [
    START_REQUEST_HEADING,
    `You can ask the app to start the agent of a ticket in your own lane (${lane.id}). This request is the only write this section allows; every other rule about writes above still holds.`,
    'A request never starts a release. Only the user starts one, by hand: never start a release, and never request an agent start for a ticket in the lane releases are started from.',
    'Tickets in this lane whose agent never ran here, and any with a request or a refusal (read-only):',
    store.listCommand,
    ...store.listNotes,
    "Being in this list doesn't make a ticket followed: it joins your followed tickets once its agent starts here. Ignore a request or refusal that names another lane.",
    '',
    'Ask only when all of these are true:',
    '- The ticket is in this lane.',
    "- It has no agent: its agent never ran here, or you follow it and its tab is gone. An \"unknown\" agent is not gone.",
    "- It isn't held, it isn't \"waiting to start\", and it has no request yet.",
    'and at least one of these:',
    ...startRequestReasons(lane, store.fullAutoReason),
    'Leave any other ticket alone: it may be parked here on purpose.',
    "Don't ask for a followed ticket whose agent stopped with open questions: report the questions. Don't ask for one that has waited over 15 minutes to start: tell the user, as above.",
    store.heldRule,
    store.restoredRule,
    store.takenOutRule,
    '',
    `Ask once per ticket. Replace only ${context.cliPath ? '<N> with the ticket number' : '<TICKET_ID> with the ticket id'}:`,
    store.requestCommand,
    ...store.requestNotes,
    '',
    "Then wait about a minute and run the list command above once more, even if you don't poll. What it shows for that ticket:",
    "- Not listed any more: the app accepted, or the ticket left this lane. Say its agent started, and follow it, only once the ticket query shows its new run here.",
    '- Listed with no request and no refusal: accepted, waiting to start. Report it as "waiting to start" and don\'t ask again. Check once more after 5 minutes and after 15, because the start can still be refused. If it still waits then, tell the user.',
    '- A refusal that says an agent is already running, or is already starting or waiting to start: nothing needs the user. An agent that died within 3 minutes of its launch counts as running until those minutes are over: if its tab is still gone then, ask once more.',
    "- Any other refusal: report its reason. Don't ask the user to start the agent, and don't ask the app again until the reason is gone.",
    "- The request is still there: report that it waits for the app, which may be closed. Don't write it again."
  ].join('\n')
}

const orchestratorQuestionSection = (session: AskingSession, context: OrchestratorPromptContext, poll: OrchestratorPollSettings): string => {
  if (orchestratorIsRemote(context.placement)) return ''
  if (context.wakesOnBackgroundCommand) return questionSection(session, context, 'in-background')
  return questionSection(session, context, orchestratorPollActive(poll) ? 'at-each-check' : 'in-turn')
}

const contextForAgent = (context: OrchestratorPromptContext, { wakesOnBackgroundCommand }: Agent): OrchestratorPromptContext => ({
  ...context,
  wakesOnBackgroundCommand
})

export const orchestratorPrompt = (
  lane: SwimLane,
  entries: AutoRunLaunchEntry[],
  context: OrchestratorPromptContext
): string => {
  const parts = orchestratorPromptParts(lane, entries, context)
  const savedPrompt = withGlobalRules(context.globalRules, laneOrchestratorPrompt(lane, context.appDefaultPrompt))
  const filledPrompt = filledSavedPrompt(savedPrompt, parts, context)
  const identity = withTrackerNotice(projectIdentityLines(parts), context)
  const prompt = [identity, filledPrompt].join('\n\n')
  const filledOrchestratorFileContext = filledMarkdownContext(context.additionalContext, ORCHESTRATOR_PROMPT_TOKENS, parts, context.variables)
  const promptWithFile = withAdditionalContext(prompt, filledOrchestratorFileContext)
  const questions = orchestratorQuestionSection({ kind: 'lane-orchestrator', laneId: lane.id }, context, lane)
  const sections = [promptWithFile, ticketScriptsSection(context, lane), startQueueSection(context), startRequestSection(context, lane), questions, filledStandingAnswersSection(context.standingAnswers, context.variables)]
  return sections.filter(Boolean).join('\n\n')
}

export const buildOrchestratorLaunch = (
  lane: SwimLane,
  entries: AutoRunLaunchEntry[],
  agent: Agent,
  context: OrchestratorPromptContext,
  model?: string
): TerminalTab => {
  const prompt = orchestratorPrompt(lane, entries, contextForAgent(context, agent))
  const title = orchestratorTabTitle(lane, context.projectPath)
  return { command: agentShellCommand(agent, prompt, { model, sessionName: title }), title }
}

export const buildHeadlessOrchestratorLaunch = (
  lane: SwimLane,
  entries: AutoRunLaunchEntry[],
  choice: AgentChoice,
  context: OrchestratorPromptContext,
  machine: string
): HeadlessOrchestratorLaunch => ({
  agentId: choice.agent.id,
  model: choice.model,
  prompt: orchestratorPrompt(lane, entries, contextForAgent(context, choice.agent)),
  sessionName: orchestratorTabTitle(lane, context.projectPath),
  machine
})

export interface AgentChoice {
  agent: Agent
  model?: string
}

export const LEAD_ORCHESTRATOR_RUN_KEY = '#lead-orchestrator'

export const DEFAULT_LEAD_ORCHESTRATOR_PROMPT = [
  '- You are the Lead orchestrator: you watch every lane orchestrator on this board and keep the board moving as a whole.',
  '- At each check, read the board state and check which lane orchestrators are running (ListAgents).',
  "- When a ticket sits in an agent lane with no running agent, or a handoff stalls for more than 15 minutes, message that lane's orchestrator and ask why.",
  '- Talk to lane orchestrators, never to ticket agents directly.',
  '- Keep a short board summary up to date for the user: tickets per lane, blocked tickets, open questions.'
].join('\n')

export const leadOrchestratorSavedPrompt = (board: Pick<ProjectBoard, 'leadOrchestratorPrompt'>): string =>
  nonBlankPrompt(board.leadOrchestratorPrompt) || DEFAULT_LEAD_ORCHESTRATOR_PROMPT

const LEAD_READ_ONLY_RULE = '- The ticket DB is read-only for you: never write it. Ask a lane orchestrator to act.'

const LEAD_QUESTIONS_ONLY_RULE =
  '- The ticket DB is read-only for you, except for the ask, confirm and withdraw commands under "Questions for the user": never write anything else to it. Ask a lane orchestrator to act.'

const leadSafetyRules = (canAskQuestions: boolean): string => [
  'Rules from the app (these override the prompt above):',
  '- Never exit, and never close your own tab or session.',
  '- Never close any tab: the user may be typing in it. Ask its lane orchestrator instead.',
  '- Message only the sessions named in this context.',
  canAskQuestions ? LEAD_QUESTIONS_ONLY_RULE : LEAD_READ_ONLY_RULE
].join('\n')

const HEADLESS_LEAD_NOTE =
  'Headless run: there are no tabs. You run in the background and stay reachable after your turn ends; ignore any rule to keep your own tab open.'

const leadTabListing = (context: OrchestratorPromptContext): string => {
  if (context.terminalId === HEADLESS_AUTO_RUN_ID) return HEADLESS_LEAD_NOTE
  const recipes = TERMINAL_TAB_RECIPES[context.terminalId]
  if (!recipes || orchestratorIsRemote(context.placement)) return `Tabs in ${context.terminalLabel} can't be listed from here.`
  return [`Open tab titles in ${context.terminalLabel}:`, recipes.listTabs].join('\n')
}

const leadLaneLine = (lane: SwimLane, context: OrchestratorPromptContext, agentFileLaneIds: Set<string>): string => {
  const hasAgentWork = laneHasAgentWork(lane, agentFileLaneIds.has(lane.id))
  const hasOrchestrator = laneRunner(lane, 'orchestrator') === 'agent'
  const orchestratorName = hasOrchestrator ? `"${orchestratorTabTitle(lane, context.projectPath)}"` : 'no lane orchestrator'
  const orchestratorPart = hasAgentWork ? ` — ${orchestratorName}` : ' — no agent work'
  return `- ${lane.id} — ${lane.name}${orchestratorPart}`
}

const leadBoardContext = (context: OrchestratorPromptContext): string => {
  const agentFileLaneIds = new Set(context.lanesWithAgentFileText ?? [])
  const laneLines = context.lanes.map((lane) => leadLaneLine(lane, context, agentFileLaneIds))
  return [
    'Board context (from the app):',
    `Your tab: "${leadOrchestratorTabTitle(context.projectPath)}"`,
    'Lanes (id — name — lane orchestrator tab title, also its session name when its agent takes one). A lane orchestrator is reachable only while ListAgents shows it running; one ListAgents does not show has no session to message:',
    ...laneLines,
    '',
    leadTicketStateSource(context),
    '',
    leadTabListing(context)
  ].join('\n')
}

const leadTicketStateSource = (context: OrchestratorPromptContext): string => {
  if (orchestratorIsRemote(context.placement)) {
    return "Ticket state: the ticket DB lives on the user's Mac, not on this machine. Ask the lane orchestrators for their tickets' state."
  }
  const heading = 'Ticket state (read-only; number, ticket id, title, lane id, run status):'
  if (context.cliPath) {
    const fields = 'number,id,title,laneId,agentRun.status'
    return [heading, trackerCliCommand(context.cliPath, 'ticket list', context.projectPath, { fields })].join('\n')
  }
  const boardSql = `SELECT number, id, title, lane_id, json_extract(agent_run_json, '$.status') FROM tickets WHERE project_path = ${sqlStringLiteral(context.projectPath)};`
  const boardQuery = `sqlite3 -readonly ${quotedTrackerDatabasePath(context.databasePath)} ${shellQuote(boardSql)}`
  return [heading, boardQuery].join('\n')
}

const leadPollStep = (settings: OrchestratorPollSettings): string => {
  const heading = 'Polling (from the app; replaces any other polling interval in the prompt above):'
  if (!orchestratorPollActive(settings)) {
    return [
      heading,
      'On start, check the board once and ask each running lane orchestrator to message you when a ticket stalls, is blocked or is handed off.',
      'Then do not poll, sleep, loop or schedule wake-ups: end your turn and wait.',
      'Check again only when a message from a lane orchestrator or the user arrives.'
    ].join('\n')
  }
  const pollMinutes = orchestratorPollMinutes(settings)
  const pollInterval = plural(pollMinutes, 'minute')
  const pollSeconds = pollMinutes * 60
  return [heading, `On start, then every ${pollInterval} (sleep ${pollSeconds}), check the board.`].join('\n')
}

export const knownLeadOrchestratorSettings = (
  settings: LeadOrchestratorSettings | undefined,
  agents: Agent[]
): LeadOrchestratorSettings => {
  const agentId = settings?.orchestratorAgentId
  const agentIsMissing = Boolean(agentId) && !agents.some((agent) => agent.id === agentId)
  return agentIsMissing ? { ...settings, orchestratorAgentId: undefined, orchestratorModel: undefined } : { ...settings }
}

export type LeadOrchestratorBoard = Pick<ProjectBoard, 'leadOrchestratorPrompt' | 'leadOrchestratorSettings'>

export const leadOrchestratorPrompt = (context: OrchestratorPromptContext, board: LeadOrchestratorBoard): string => {
  const { variables } = context
  const projectName = context.projectName || context.projectPath
  const identityLines = [`Project: ${projectName}`, `Project id: ${context.projectPath}`].join('\n')
  const identity = withTrackerNotice(identityLines, context)
  const databaseReference = context.cliPath ? orchestratorDatabaseReference(context) : trackerDatabaseReference(context)
  const savedPrompt = withDatabasePathReplaced(leadOrchestratorSavedPrompt(board), databaseReference).trim()
  const filledPrompt = fillVariables(savedPrompt, variables)
  const filledFileContext = filledMarkdownContext(context.additionalContext, {}, {}, variables)
  const promptWithFile = withAdditionalContext([identity, filledPrompt].join('\n\n'), filledFileContext)
  const savedPoll = board.leadOrchestratorSettings ?? {}
  const runsOnAnotherMachine = Boolean(context.placement?.orchestratorHost)
  const poll = runsOnAnotherMachine ? { ...savedPoll, orchestratorPollActive: true } : savedPoll
  const pollStep = leadPollStep(poll)
  const standingAnswers = filledStandingAnswersSection(context.standingAnswers, variables)
  const questions = orchestratorQuestionSection({ kind: 'lead' }, context, poll)
  const sections = [promptWithFile, leadBoardContext(context), pollStep, standingAnswers, questions, leadSafetyRules(questions !== '')]
  return sections.filter(Boolean).join('\n\n')
}

export const buildLeadOrchestratorLaunch = (
  choice: AgentChoice,
  context: OrchestratorPromptContext,
  board: LeadOrchestratorBoard
): TerminalTab => {
  const prompt = leadOrchestratorPrompt(contextForAgent(context, choice.agent), board)
  const title = leadOrchestratorTabTitle(context.projectPath)
  return { command: agentShellCommand(choice.agent, prompt, { model: choice.model, sessionName: title }), title }
}

export const buildHeadlessLeadOrchestratorLaunch = (
  choice: AgentChoice,
  context: OrchestratorPromptContext,
  board: LeadOrchestratorBoard,
  machine: string
): HeadlessOrchestratorLaunch => ({
  agentId: choice.agent.id,
  model: choice.model,
  prompt: leadOrchestratorPrompt(contextForAgent(context, choice.agent), board),
  sessionName: leadOrchestratorTabTitle(context.projectPath),
  machine
})

// No orchestrator agent of its own means "same as the ticket agent", model
// included unless the lane names one for the orchestrator.
export const orchestratorAgentChoice = (
  lane: Pick<SwimLane, 'orchestratorAgentId' | 'orchestratorModel'>,
  ticketChoice: AgentChoice,
  agents: Agent[]
): AgentChoice => {
  const orchestratorModel = lane.orchestratorModel?.trim() || undefined
  if (lane.orchestratorAgentId) {
    const orchestratorAgent = findAgent(agents, lane.orchestratorAgentId)
    return { agent: orchestratorAgent, model: orchestratorModel }
  }
  return { agent: ticketChoice.agent, model: orchestratorModel ?? ticketChoice.model }
}
