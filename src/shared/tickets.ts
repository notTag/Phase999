import type { ProjectBoard } from './board.js'
import type { PullRequestState } from './github.js'

export interface NextLaneRule {
  rule: string
  laneId: string
}

export const isNextLaneRule = (value: unknown): value is NextLaneRule => {
  if (typeof value !== 'object' || value === null) return false
  const { rule, laneId } = value as Record<string, unknown>
  return typeof rule === 'string' && typeof laneId === 'string'
}

export interface StartRequest {
  id: string
  laneId: string
}

export interface StartRefusal extends StartRequest {
  reason: string
}

const isFilledText = (value: unknown): value is string => typeof value === 'string' && value.trim() !== ''

export const isStartRequest = (value: unknown): value is StartRequest => {
  if (typeof value !== 'object' || value === null) return false
  const { id, laneId } = value as Record<string, unknown>
  return isFilledText(id) && isFilledText(laneId)
}

export const isStartRefusal = (value: unknown): value is StartRefusal =>
  isStartRequest(value) && isFilledText((value as Partial<StartRefusal>).reason)

export const LANE_RUNNERS = ['agent', 'script', 'none'] as const

export type LaneRunner = (typeof LANE_RUNNERS)[number]

export const isLaneRunner = (value: unknown): value is LaneRunner => LANE_RUNNERS.some((runner) => runner === value)

export interface SwimLane {
  id: string
  name: string
  agentPrompt: string
  // Path to a markdown file whose contents supplement agentPrompt. Both are
  // used together when the lane's agent runs; either may be empty.
  agentFilePath: string
  orchestratorPrompt?: string
  orchestratorFilePath?: string
  currentAgentOrchestratorPrompt?: string
  // What the lane's Auto Run button launches: which agent works each ticket and
  // which terminal hosts the tabs. Absent means the defaults.
  autoRunAgentId?: string
  autoRunTerminalId?: string
  autoRunHost?: string
  autoRunRemotePaths?: Record<string, string>
  orchestratorHost?: string
  // Model handed to the Auto Run agent's CLI. Absent means the CLI's own default.
  autoRunModel?: string
  // Agent and model for the orchestrator tab. Absent agent means the run's
  // ticket agent; absent model means the run's ticket model when the agent is too.
  orchestratorAgentId?: string
  orchestratorModel?: string
  // Each Auto Run ticket gets its own git worktree and branch off freshly
  // fetched main. Absent (lanes saved before it existed) means on.
  autoRunWorktrees?: boolean
  fullAuto?: boolean
  // A ticket entering this lane counts as closed in the metrics panel. Absent means no.
  closesTicket?: boolean
  // How often this lane's Auto Run orchestrator polls, in whole minutes. Absent means 2.
  orchestratorPollMinutes?: number
  // Off means this lane's Auto Run opens no orchestrator tab. Absent means on.
  orchestratorPollActive?: boolean
  // Where this lane's tickets go on completion when they set no Next Lane of
  // their own. Absent means None.
  nextLaneId?: string
  nextLaneRules?: NextLaneRule[]
  // Where the lane's node sits in the graph view. Absent means its default row slot.
  graphPosition?: { x: number; y: number }
  stacksBelowPrevious?: boolean
  agentRunner?: LaneRunner
  orchestratorRunner?: LaneRunner
  agentScriptPath?: string
  orchestratorScriptPath?: string
}

export const STORY_POINTS = [1, 2, 3, 5, 8, 13] as const

export type StoryPoints = (typeof STORY_POINTS)[number]

export const isStoryPoints = (value: unknown): value is StoryPoints => STORY_POINTS.some((points) => points === value)

export interface ChecklistItem {
  text: string
  done: boolean
}

export const AGENT_RUN_STATUSES = ['running', 'succeeded', 'failed', 'blocked', 'interrupted'] as const

export type AgentRunStatus = (typeof AGENT_RUN_STATUSES)[number]

// Captures what a swim lane's agent produced for a ticket. Only the most recent
// run is kept: the board is a working surface, not an audit log.
// Written once BEFORE the agent starts (status 'running') so a run that dies
// mid-way still leaves its session id behind to resume from.
export interface TicketAgentRun {
  at: string
  laneId: string
  output: string
  // Absent on runs saved before it existed; those show no completed badge
  // rather than claiming a success nobody recorded.
  succeeded?: boolean
  // When someone opened the ticket after this run finished. Absent = unseen, so
  // runs saved before it existed still surface their result once.
  seenAt?: string
  // Authoritative when present; runs saved before it existed fall back to `succeeded`.
  status?: AgentRunStatus
  startedAt?: string
  launchedAt?: string
  mode?: 'headless' | 'terminal'
  // The agent CLI's own session id, picked by the app so Resume works even when
  // the run died before printing anything.
  sessionId?: string
  // Claude looks sessions up per working directory, so Resume runs from here.
  cwd?: string
  attempts?: number
  agentId?: string
  // The terminal a tab run opened in, so its tab can be looked for later.
  terminalId?: string
  // The title that tab opened with, looked for as-is even if the ticket is renamed.
  tabTitle?: string
  host?: string
  spaceId?: number
  runner?: 'script'
  runId?: string
  appStartedAt?: number
  exitCode?: number
}

export type AgentSessionKillOutcome = 'killed' | 'not-found' | 'failed'

export interface AgentSessionKill {
  outcome: AgentSessionKillOutcome
  isStillRunning?: boolean
  error?: string
}

export const isScriptRun = (run: { runner?: 'script' } | undefined): boolean => run?.runner === 'script'

export const canEndRunProcess = (run: TicketAgentRun): boolean => {
  const isHeadlessRunWithId = run.mode === 'headless' && Boolean(run.runId)
  return isHeadlessRunWithId || Boolean(run.sessionId)
}

export const hasKillableAgentRun = ({ agentRun }: { agentRun?: TicketAgentRun }): boolean =>
  agentRun?.status === 'running' && canEndRunProcess(agentRun)

export const finishedRunStatus = ({ succeeded, blocked }: { succeeded: boolean; blocked?: boolean }): AgentRunStatus => {
  if (blocked) return 'blocked'
  return succeeded ? 'succeeded' : 'failed'
}

export type AgentRunBadge = 'running' | 'succeeded' | 'failed' | 'blocked' | 'interrupted'

// Lane-scoped: each lane has its own prompt, so a run finished in an earlier
// lane says nothing about the work in this one. A running record shows even
// once seen: opening the ticket mid-run doesn't make the run any less live.
export const agentRunBadge = (ticket: Ticket, running: boolean): AgentRunBadge | null => {
  if (running) return 'running'
  const lastRun = ticket.agentRun
  if (!lastRun || lastRun.laneId !== ticket.laneId) return null
  if (lastRun.status === 'running') return 'running'
  if (lastRun.seenAt !== undefined) return null
  if (lastRun.status === 'interrupted') return 'interrupted'
  if (lastRun.status === 'blocked') return 'blocked'
  if (lastRun.succeeded === undefined) return null
  return lastRun.succeeded ? 'succeeded' : 'failed'
}

export const hasUnseenAgentResult = (ticket: Ticket): boolean => {
  const badge = agentRunBadge(ticket, false)
  return badge !== null && badge !== 'running'
}

export interface Ticket {
  id: string
  // Human-facing ticket number, unique within its board and stable once assigned.
  number: number
  laneId: string
  title: string
  description: string
  createdAt: string
  // Every field below is optional so boards saved before it existed still load
  // unchanged — there is no migration step, only absent values.
  updatedAt?: string
  labels?: string[]
  branchName?: string
  worktreePath?: string
  pullRequestUrl?: string
  // Last state GitHub reported for that PR, cached so the board renders
  // without the network. Refreshed by the store, never typed in by hand.
  pullRequestState?: PullRequestState
  pullRequestMergedAt?: string
  // Who picked this ticket up. Absent means nobody has.
  assigneeId?: string
  storyPoints?: StoryPoints
  checklist?: ChecklistItem[]
  // Which configured agent this ticket is earmarked for. Absent means none has
  // been chosen, which is every ticket until agents exist in state.
  agentId?: string
  // Model for this ticket's own Run / Open In. Absent means the CLI's default.
  model?: string
  agentRun?: TicketAgentRun
  // Set only on tickets imported from GitHub. Doubles as the dedupe key so
  // re-pulling issues updates nothing and duplicates nothing.
  externalId?: string
  externalUrl?: string
  fullAuto?: boolean
  // Any further http(s) links: design docs, threads, related issues. Absent means none.
  externalLinks?: string[]
  // Absolute paths of image copies under <userData>/attachments/<ticketId>/. Absent means none.
  images?: string[]
  // The ticket's own Next Lane, overriding its lane's. Cleared once a completion
  // move lands, so the ticket then inherits; Full auto is what arms it.
  moveToLaneId?: string
  nextLaneRules?: NextLaneRule[]
  // Free text, one rule per line or bullet, confirmed by a person or an agent.
  // With rules, the ticket completes only once they pass AND the checklist does.
  moveRules?: string
  // The lane the rules were confirmed in. They pass only while the ticket still
  // sits there, so any move resets them without clearing code (like agentRunBadge).
  moveRulesPassedLaneId?: string
  // The lane where the ticket completed but nothing moved it (Full auto was off).
  readyLaneId?: string
  // The release this ticket ships in, MAJOR.MINOR.PATCH. Absent means unset.
  version?: string
  // Slot set by a drag, 1-based. It counts only while lanePositionLaneId is the
  // ticket's laneId; anywhere else the ticket is unplaced and sorts by number.
  lanePosition?: number
  lanePositionLaneId?: string
  machine?: string
  waitsFor?: number[]
  holdLaneId?: string
  startRequest?: StartRequest
  startRefusal?: StartRefusal
  laneVisits?: LaneVisit[]
  restoredAt?: string
}

export interface LaneVisit {
  laneId: string
  enteredAt: string
  leftAt?: string
  backfilled?: boolean
}

export type StoreOwnedTicketField = 'laneVisits' | 'restoredAt'

export const withoutStoreOwnedFields = <T extends Partial<Ticket>>({
  laneVisits: _laneVisits,
  restoredAt: _restoredAt,
  ...ticket
}: T) => ticket

export type TicketPatch = Partial<Omit<Ticket, 'id' | 'createdAt' | 'updatedAt'>>

// Prefilled into a new ticket so descriptions arrive in the shape a lane's agent
// can act on. Discarded on save when left untouched, so an unused template never
// persists as noise.
export const TICKET_DESCRIPTION_TEMPLATE = `## Context

## Acceptance criteria
-

## Out of scope
`

// Labels are typed into a single comma-separated input, so parsing has to
// survive stray whitespace, empty segments, and repeats.
export const parseLabels = (value: string): string[] => {
  const segments = value.split(',')
  const trimmedSegments = segments.map((segment) => segment.trim())
  const nonEmptySegments = trimmedSegments.filter(Boolean)
  return [...new Set(nonEmptySegments)]
}

export const formatLabels = (labels: string[] = []) => labels.join(', ')

export const addChecklistItem = (checklist: ChecklistItem[] = [], text: string): ChecklistItem[] => [
  ...checklist,
  { text, done: false }
]

export const setChecklistItemDone = (
  checklist: ChecklistItem[] = [],
  index: number,
  done: boolean
): ChecklistItem[] => checklist.map((item, itemIndex) => (itemIndex === index ? { ...item, done } : item))

export const removeChecklistItem = (checklist: ChecklistItem[] = [], index: number): ChecklistItem[] =>
  checklist.filter((_, itemIndex) => itemIndex !== index)

// Returns the same array for a non-web or duplicate URL.
export const addExternalLink = (links: string[] = [], url: string): string[] => {
  const trimmedUrl = url.trim()
  const isNewWebUrl = isWebUrl(trimmedUrl) && !links.includes(trimmedUrl)
  return isNewWebUrl ? [...links, trimmedUrl] : links
}

export const removeExternalLink = (links: string[] = [], index: number): string[] =>
  links.filter((_, linkIndex) => linkIndex !== index)

export const checklistProgress = (checklist: ChecklistItem[] = []) => {
  const doneItems = checklist.filter((item) => item.done)
  return { done: doneItems.length, total: checklist.length }
}

// Searched as one string so a query matches a ticket by number, prose, label, or
// branch without the caller knowing which field it hit.
export const ticketSearchText = (ticket: Ticket) => {
  const labels = formatLabels(ticket.labels)
  const branchName = ticket.branchName ?? ''
  return `#${ticket.number} ${ticket.title} ${ticket.description} ${labels} ${branchName}`.toLowerCase()
}

const placedPosition = (ticket: Ticket): number | undefined => {
  const placedInItsLane = ticket.lanePositionLaneId === ticket.laneId
  return placedInItsLane ? ticket.lanePosition : undefined
}

export const compareLaneOrder = (left: Ticket, right: Ticket) => {
  const leftPosition = placedPosition(left)
  const rightPosition = placedPosition(right)
  const byNumber = left.number - right.number
  if (leftPosition === undefined && rightPosition === undefined) return byNumber
  if (leftPosition === undefined) return 1
  if (rightPosition === undefined) return -1
  return leftPosition - rightPosition || byNumber
}

export const groupTicketsByLane = (tickets: Ticket[], keepTicket: (ticket: Ticket) => boolean) => {
  const ticketsByLane = new Map<string, Ticket[]>()
  for (const ticket of tickets) {
    if (!keepTicket(ticket)) continue
    const laneTickets = ticketsByLane.get(ticket.laneId)
    if (laneTickets) laneTickets.push(ticket)
    else ticketsByLane.set(ticket.laneId, [ticket])
  }
  for (const laneTickets of ticketsByLane.values()) laneTickets.sort(compareLaneOrder)
  return ticketsByLane
}

export interface LaneDropAnchor {
  beforeTicketId: string | null
  afterTicketId: string | null
}

const insertIndexFor = (laneOrder: Ticket[], anchor: LaneDropAnchor) => {
  const beforeIndex = laneOrder.findIndex((ticket) => ticket.id === anchor.beforeTicketId)
  if (beforeIndex >= 0) return beforeIndex
  const afterIndex = laneOrder.findIndex((ticket) => ticket.id === anchor.afterTicketId)
  if (afterIndex >= 0) return afterIndex + 1
  return laneOrder.length
}

export const placeTicketsInLane = (
  tickets: Ticket[],
  carriedIds: string[],
  targetLaneId: string,
  anchor: LaneDropAnchor
): Ticket[] => {
  const carriedIdSet = new Set(carriedIds)
  const ticketById = new Map(tickets.map((ticket) => [ticket.id, ticket]))
  const carriedBlock = carriedIds.flatMap((ticketId) => ticketById.get(ticketId) ?? [])
  const stayingInLane = tickets.filter((ticket) => ticket.laneId === targetLaneId && !carriedIdSet.has(ticket.id))
  const laneOrder = stayingInLane.sort(compareLaneOrder)
  const insertIndex = insertIndexFor(laneOrder, anchor)
  const nextLaneOrder = [...laneOrder.slice(0, insertIndex), ...carriedBlock, ...laneOrder.slice(insertIndex)]
  const positionById = new Map(nextLaneOrder.map((ticket, index) => [ticket.id, index + 1]))
  return tickets.map((ticket) => {
    const lanePosition = positionById.get(ticket.id)
    if (lanePosition === undefined) return ticket
    const alreadyThere =
      ticket.laneId === targetLaneId && ticket.lanePosition === lanePosition && ticket.lanePositionLaneId === targetLaneId
    if (alreadyThere) return ticket
    return { ...ticket, laneId: targetLaneId, lanePosition, lanePositionLaneId: targetLaneId }
  })
}

export const clearStaleLanePositions = (board: ProjectBoard): ProjectBoard => {
  const isStale = (ticket: Ticket) => ticket.lanePositionLaneId != null && ticket.lanePositionLaneId !== ticket.laneId
  if (!board.tickets.some(isStale)) return board
  const withoutStale = (ticket: Ticket): Ticket => {
    if (!isStale(ticket)) return ticket
    const { lanePosition: _lanePosition, lanePositionLaneId: _lanePositionLaneId, ...unplaced } = ticket
    return unplaced
  }
  return { ...board, tickets: board.tickets.map(withoutStale) }
}

// A scheme-less href would resolve against the app's own origin instead of
// opening in the OS browser, so only absolute http(s) URLs become links.
export const isWebUrl = (url: string | undefined): url is string => /^https?:\/\//.test(url ?? '')
