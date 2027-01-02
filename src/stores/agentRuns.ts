import { phase999Api } from '@/services/phase999Api'
import { errorMessage } from '@/shared/errorMessage'
import {
  autoRunAgentFor,
  autoRunModelFor,
  autoRunOrchestratorFor,
  autoRunTerminalFor,
  knownAutoRunDefaults
} from '@/shared/autoRun'
import { resolveAutoRunTerminal, TERMINAL_TARGETS } from '@/shared/openInTargets'
import { useMachinesStore } from '@/stores/machines'
import { useOpenInStore } from '@/stores/openIn'
import type { ProjectHandoffs, ProjectsStore } from '@/stores/projects'
import { undeliveredTicketAgentAnswers } from '@/stores/questions'
import { withoutHeldTickets } from '@/stores/ticketWaits'
import {
  agentResumeCommand,
  agentRunningReason,
  agentStartingReason,
  agentSupportsResume,
  autoRunUsesWorktrees,
  availableAgents,
  boardLaneById,
  buildAutoRunLaunch,
  buildOrchestratorLaunch,
  buildScriptLaunch,
  canEndRunProcess,
  canResume,
  DEFAULT_AGENT,
  currentLaneOf,
  effectiveMachine,
  isRemoteMachine,
  isScriptRun,
  isUuid,
  knownSessionWindows,
  launchOnMachine,
  LOCAL_MACHINE,
  orchestratorSessionName,
  findAgent,
  homeRelativeRemotePath,
  finishedRunStatus,
  getBoard,
  hasKillableAgentRun,
  headlessOrchestratorEntries,
  isFullAuto,
  isInNoWorkflow,
  joinNotices,
  LANE_NOT_IN_WORKFLOW_REASON,
  laneHasAgentWork,
  laneLaunchPlan,
  laneStartRefusal,
  leadOrchestratorTabTitle,
  LEAD_ORCHESTRATOR_RUN_KEY,
  newAgentSessionId,
  orchestratorAgentChoice,
  orchestratorPromptContext,
  plural,
  ticketMachinesHost,
  RESUME_PROMPT,
  reportedNextLaneId,
  routedNextLaneRules,
  leftLaneAgentRuns,
  runningAgentRuns,
  runsToCloseOut,
  runsToInterrupt,
  runTabTitle,
  skippedRunsNotice,
  splitRunnable,
  ticketTabTitle,
  trackerCliNotice,
  type AgentRetryEvent,
  type AgentSessionKill,
  type AutoRunLaunchEntry,
  type HeadlessAutoRunEntry,
  type HeadlessOrchestratorLaunch,
  type HeadlessOrchestratorRun,
  type LaneHandoff,
  type LaneScriptLaunch,
  type LaneLaunchPlan,
  type OpenSession,
  type OpenTab,
  type ProjectBoard,
  type Question,
  type RemoteTarget,
  type SessionWindowChoice,
  type TabLiveness,
  type TerminalTab,
  type Ticket,
  type TicketAgentRun
} from '@/shared/projectTypes'
import { autoRunKey, launchKey } from '@/shared/launchProblem'
import {
  alreadyWaitingNotice,
  hasLostConnection,
  isWaitingToStart,
  joinStartQueue,
  killSettled,
  leaveStartQueueToRun,
  type HeadlessTurn,
  type JoinedStarts,
  type QueuedStart
} from '@/stores/startQueue'
import {
  endedOrchestratorScriptRun,
  endedScriptRuns,
  isHeadlessScriptRunning,
  isOrchestratorScriptRunning,
  laneScriptRefusal,
  SCRIPT_INTERRUPTED_OUTPUT,
  startHeadlessOrchestratorScript
} from '@/stores/laneScripts'

const groupByLaunch = (toLaneHandoffs: LaneHandoff[]): LaneHandoff[][] => {
  const groups = new Map<string, LaneHandoff[]>()
  for (const handoff of toLaneHandoffs) {
    const useWorktrees = autoRunUsesWorktrees(handoff.toLane, handoff.ticket)
    const groupKey = `${handoff.toLane.id}:${useWorktrees}:${handoff.retriesUsed ?? 0}:${handoff.startRequest !== undefined}`
    const group = groups.get(groupKey) ?? []
    group.push(handoff)
    groups.set(groupKey, group)
  }
  return [...groups.values()]
}

const assertMachinesReachable = async (machineRefs: string[]) => {
  const machines = useMachinesStore()
  const remoteRefs = [...new Set(machineRefs.filter(isRemoteMachine))]
  const connectionTests = remoteRefs.map((machineRef) => machines.testMachine(machineRef))
  const results = await Promise.all(connectionTests)
  const failedTest = results.find((result) => !result.ok)
  if (failedTest) throw new Error(failedTest.message)
}

const remoteMachinesNote = (machineRefs: string[]) => {
  const machines = useMachinesStore()
  const remoteRefs = [...new Set(machineRefs.filter(isRemoteMachine))]
  const remoteLabels = remoteRefs.map((machineRef) => machines.labelOf(machineRef))
  return remoteLabels.length > 0 ? ` on ${remoteLabels.join(', ')}` : ''
}

const groupByMachine = (entries: HeadlessAutoRunEntry[]) => {
  const groups = new Map<string, HeadlessAutoRunEntry[]>()
  for (const entry of entries) {
    const machineRef = entry.machine ?? LOCAL_MACHINE
    groups.set(machineRef, [...(groups.get(machineRef) ?? []), entry])
  }
  return groups
}

// Handoffs that arrived while their lane was launching. The move is already in
// state, so no later diff would see it again: they run when the lane frees up.
const deferredHandoffs = new Map<string, ProjectHandoffs>()

const deferHandoffs = (projectPath: string, handoffs: LaneHandoff[]) => {
  const runKey = autoRunKey(projectPath, handoffs[0].toLane.id)
  const deferred = deferredHandoffs.get(runKey) ?? { projectPath, handoffs: [] }
  deferred.handoffs.push(...handoffs)
  deferredHandoffs.set(runKey, deferred)
}

const takeDeferredHandoffs = (runKey: string): ProjectHandoffs | undefined => {
  const deferred = deferredHandoffs.get(runKey)
  deferredHandoffs.delete(runKey)
  return deferred
}

const launchKeysIn = (laneId: string, tickets: Ticket[]) => tickets.map(({ id }) => launchKey(id, laneId))

const handoffLaunchKeys = (handoffs: LaneHandoff[]) => handoffs.map(({ ticket, toLane }) => launchKey(ticket.id, toLane.id))

const markLaunching = (store: ProjectsStore, launchKeys: string[]) => {
  for (const key of launchKeys) store.launching[key] = true
}

const unmarkLaunching = (store: ProjectsStore, launchKeys: string[]) => {
  for (const key of launchKeys) delete store.launching[key]
}

export interface LaunchFailure {
  reason: string
  canPass: boolean
}

class PassingLaunchError extends Error {}

const openSessionTabs = async (...launch: Parameters<typeof phase999Api.autoRunLane>) => {
  const result = await phase999Api.autoRunLane(...launch)
  if (result.passingFailure) throw new PassingLaunchError(result.passingFailure)
  return result
}

export const agentRunsUpdate =
  (runByTicketId: Map<string, TicketAgentRun>) =>
  (board: ProjectBoard): ProjectBoard => ({
    ...board,
    tickets: board.tickets.map((ticket) => {
      const agentRun = runByTicketId.get(ticket.id)
      return agentRun ? { ...ticket, agentRun } : ticket
    })
  })

type WorktreePlacement = Pick<Ticket, 'branchName' | 'worktreePath'>

const withWorktreePlacement = (ticket: Ticket, placement: WorktreePlacement, updatedAt: string): Ticket => {
  const isUnchanged = ticket.branchName === placement.branchName && ticket.worktreePath === placement.worktreePath
  return isUnchanged ? ticket : { ...ticket, ...placement, updatedAt }
}

// Only touches a run that is still the one the caller saw: a run restarted or
// resumed in between keeps its own record.
const isSameRun = (ticket: Ticket, run: TicketAgentRun) =>
  ticket.agentRun?.startedAt === run.startedAt && ticket.agentRun?.sessionId === run.sessionId

const INTERRUPTED_OUTPUT = 'The agent session ended before the run finished. Resume picks it back up; Run starts over.'

const INTERRUPTED_WITHOUT_SESSION_OUTPUT = 'The agent ended before the run finished. Run starts it again.'

const interruptedRun = (run: TicketAgentRun, at: string): TicketAgentRun => ({
  ...run,
  at,
  status: 'interrupted',
  succeeded: false,
  seenAt: undefined,
  output: run.output || interruptedOutputOf(run)
})

const interruptedOutputOf = (run: TicketAgentRun) => {
  if (isScriptRun(run)) return SCRIPT_INTERRUPTED_OUTPUT
  return run.sessionId ? INTERRUPTED_OUTPUT : INTERRUPTED_WITHOUT_SESSION_OUTPUT
}

const KILLED_OUTPUT = 'Killed from Phase999. Resume picks it back up; Run starts over.'

const KILLED_WITHOUT_SESSION_OUTPUT = 'Killed from Phase999. Run starts it again.'

const KILLED_BEFORE_START_OUTPUT = 'Killed from Phase999 before the agent started. Run starts it again.'

const STOPPED_SCRIPT_OUTPUT = 'Stopped from Phase999. Run starts it again.'

const killedOutputOf = (run: TicketAgentRun) => {
  if (isScriptRun(run)) return STOPPED_SCRIPT_OUTPUT
  return run.sessionId ? KILLED_OUTPUT : KILLED_WITHOUT_SESSION_OUTPUT
}

const joinOutputs = (...outputs: string[]) => outputs.filter(Boolean).join('\n\n')

const killedRun = (run: TicketAgentRun, at: string): TicketAgentRun => ({
  ...interruptedRun(run, at),
  output: run.output || killedOutputOf(run)
})

const closedOutRun = (run: TicketAgentRun, at: string): TicketAgentRun => ({
  ...run,
  at,
  status: 'succeeded',
  succeeded: true
})

// Fetched once: main's start time never changes while the renderer lives.
let appStartedAtPromise: Promise<number> | undefined
const appStartedAt = () => {
  // A failed fetch is forgotten, or one early IPC error would stop every later reconcile.
  appStartedAtPromise ??= phase999Api
    .appStartedAt()
    .then((startedAt) => Date.parse(startedAt))
    .catch((error: unknown) => {
      appStartedAtPromise = undefined
      throw error
    })
  return appStartedAtPromise
}

export const scriptLaunchOf = (laneId: string, plan: LaneLaunchPlan, tickets: Ticket[]): LaneScriptLaunch | undefined => {
  const runsTickets = plan.tickets === 'script'
  const runsOrchestrator = plan.orchestrator === 'script'
  if (!runsTickets && !runsOrchestrator) return undefined
  return { laneId, runsTickets, runsOrchestrator, ticketIds: tickets.map(({ id }) => id) }
}

export const agentLaunchLabel = (plan: LaneLaunchPlan, isHeadless = false): string | undefined => {
  if (plan.tickets === 'agent') return 'Agent'
  if (plan.orchestrator !== 'agent') return undefined
  return isHeadless ? 'Headless orchestrator' : 'Orchestrator'
}

const laneBusyNotice = (laneName: string) =>
  `${laneName} is still starting other agents, so nothing was started. Run it again in a moment.`

export async function withClaimedLane(
  store: ProjectsStore,
  projectPath: string,
  laneId: string,
  launch: () => Promise<boolean>
): Promise<boolean> {
  const runKey = autoRunKey(projectPath, laneId)
  if (store.autoRunning[runKey]) {
    const laneName = boardLaneById(store.board(projectPath), laneId)?.name ?? laneId
    store.notice = laneBusyNotice(laneName)
    return false
  }
  store.autoRunning[runKey] = true
  try {
    return await launch()
  } finally {
    store.autoRunning[runKey] = false
    store.startDeferredHandoffs(runKey)
  }
}

const launchHandoffGroup = async (
  store: ProjectsStore,
  projectPath: string,
  groupedHandoffs: LaneHandoff[]
): Promise<LaneHandoff[]> => {
  const agents = availableAgents(store.state)
  const pickerTargetId = useOpenInStore().selectedId
  const machines = useMachinesStore()
  const toLane = groupedHandoffs[0].toLane
  const agentFileContext = await store.readLaneMarkdownContext(projectPath, toLane, 'agent')
  const undeliveredAtLaunch = await undeliveredTicketAgentAnswers(projectPath)
  const isRequested = groupedHandoffs[0].startRequest !== undefined
  const refuseTickets = (tickets: Ticket[], reasonFor: (ticket: Ticket) => string) => {
    const refusedIds = new Set(tickets.map(({ id }) => id))
    const refusedHandoffs = groupedHandoffs.filter(({ ticket }) => refusedIds.has(ticket.id))
    for (const handoff of refusedHandoffs) void store.refuseRequestedStart(projectPath, handoff, reasonFor(handoff.ticket))
  }
  const requestRefusal = isRequested ? laneStartRefusal(toLane, agentFileContext !== undefined) : undefined
  if (requestRefusal) {
    refuseTickets(groupedHandoffs.map(({ ticket }) => ticket), () => requestRefusal)
    return []
  }
  if (!laneHasAgentWork(toLane, agentFileContext !== undefined)) return []
  const groupTickets = groupedHandoffs.map(({ ticket }) => ticket)
  const waiting = groupTickets.filter((ticket) => isWaitingToStart(store, { ...ticket, laneId: toLane.id }))
  const { skipped } = splitRunnable(groupTickets, toLane.id)
  const skippedIds = new Set([...waiting, ...skipped].map((ticket) => ticket.id))
  refuseTickets(waiting, ({ number }) => agentStartingReason(number, toLane.name))
  refuseTickets(skipped, ({ number }) => agentRunningReason(number, toLane.name))
  const reachableLastRunHost = (ticket: Ticket) => {
    const lastRunHost = ticket.agentRun?.host
    return lastRunHost && !machines.launchBlocker(projectPath, lastRunHost) ? lastRunHost : undefined
  }
  const machineOf = (ticket: Ticket) => {
    const laneOrLastRunHost = toLane.autoRunHost || reachableLastRunHost(ticket)
    return effectiveMachine(ticket, { autoRunHost: laneOrLastRunHost })
  }
  const blockerOf = (ticket: Ticket) => machines.launchBlocker(projectPath, machineOf(ticket))
  const startableHandoffs = groupedHandoffs.filter(({ ticket }) => !skippedIds.has(ticket.id))
  const startableTickets = startableHandoffs.map(({ ticket }) => ticket)
  const plan = laneLaunchPlan(toLane, startableTickets.length)
  const machineOfTicket = (ticket: Ticket) => effectiveMachine(ticket, toLane)
  const scriptCheck = { projectPath, lane: toLane, plan, tickets: startableTickets, machineOfTicket }
  const scriptRefusal = startableTickets.length > 0 ? await laneScriptRefusal(scriptCheck) : undefined
  if (scriptRefusal) {
    store.noteFailedHandoffs(projectPath, startableHandoffs, { reason: scriptRefusal, canPass: false })
    return []
  }
  const launchLabel = startableTickets.length > 0 ? agentLaunchLabel(plan) : undefined
  const trackerProblem = launchLabel && (await store.ticketTrackerProblem(launchLabel))
  if (trackerProblem) {
    store.noteFailedHandoffs(projectPath, startableHandoffs, { reason: trackerProblem, canPass: false })
    return []
  }
  const runsTicketScripts = plan.tickets === 'script'
  const blockedHandoffs = runsTicketScripts ? [] : startableHandoffs.filter(({ ticket }) => blockerOf(ticket))
  if (blockedHandoffs.length > 0) {
    const blockedAt = new Date().toISOString()
    const blockedRuns = blockedHandoffs.map(({ ticket }): [string, TicketAgentRun] => [
      ticket.id,
      {
        at: blockedAt,
        startedAt: blockedAt,
        laneId: toLane.id,
        output: blockerOf(ticket) ?? '',
        status: 'failed',
        succeeded: false,
        mode: 'terminal',
        host: ticket.agentRun?.host
      }
    ])
    const blockers = new Set(blockedRuns.map(([, run]) => run.output))
    await store.updateBoardForHandoff(projectPath, agentRunsUpdate(new Map(blockedRuns)))
    store.noteFailedHandoffs(projectPath, blockedHandoffs, { reason: [...blockers].join('\n'), canPass: false })
  }
  const laneHandoffs = startableHandoffs.filter((handoff) => !blockedHandoffs.includes(handoff))
  const skippedNotice = joinNotices(skippedRunsNotice(skipped, toLane.name), alreadyWaitingNotice(waiting, toLane.name))
  if (laneHandoffs.length === 0) {
    if (skippedNotice) store.notice = skippedNotice
    return []
  }
  const ticketNumbers = laneHandoffs.map(({ ticket }) => `#${ticket.number}`).join(', ')
  if (store.autoRunning[autoRunKey(projectPath, toLane.id)]) {
    deferHandoffs(projectPath, laneHandoffs)
    const queuedNotice = `${isRequested ? 'Auto Run' : 'Full auto'} queued ${ticketNumbers}: ${toLane.name} Auto Run already running`
    store.notice = joinNotices(queuedNotice, skippedNotice)
    return laneHandoffs
  }
  const boardPreferences = store.boardPreferences(projectPath)
  const savedAutoRunDefaults = boardPreferences.autoRunDefaults
  const savedSessionWindows = knownSessionWindows(boardPreferences.sessionWindows)
  const autoRunDefaults = knownAutoRunDefaults(savedAutoRunDefaults, agents, (machineRef) => machines.isKnown(machineRef))
  const agent = autoRunAgentFor(toLane, autoRunDefaults, agents)
  const model = autoRunModelFor(toLane, autoRunDefaults, agents)
  const terminal = autoRunTerminalFor(toLane, autoRunDefaults, pickerTargetId)
  const useWorktrees = autoRunUsesWorktrees(toLane, laneHandoffs[0].ticket)
  const orchestratorPicks = autoRunOrchestratorFor(toLane, autoRunDefaults, agents)
  const orchestratorSettings = {
    orchestratorAgentId: orchestratorPicks.orchestratorAgentId || undefined,
    orchestratorModel: orchestratorPicks.orchestratorModel
  }
  const orchestratorChoice = orchestratorAgentChoice(orchestratorSettings, { agent, model }, agents)
  const orchestratorMachineRef = toLane.orchestratorHost || autoRunDefaults.orchestratorMachine || LOCAL_MACHINE
  const startsOrchestratorAgent = plan.orchestrator === 'agent'
  const orchestratorName = startsOrchestratorAgent
    ? orchestratorSessionName(orchestratorChoice.agent, toLane, projectPath)
    : undefined
  const agentLaunchFor = (ticket: Ticket, undeliveredAnswers: Question[], queuedEntry?: AutoRunLaunchEntry): AutoRunLaunchEntry => {
    const machineRef = queuedEntry ? LOCAL_MACHINE : machineOf(ticket)
    const remoteHost = isRemoteMachine(machineRef) ? machines.labelOf(machineRef) : undefined
    const promptContext = { ...store.promptContextFor(ticket, projectPath), agentFileContext, undeliveredAnswers, remoteHost, orchestratorName }
    const launch = buildAutoRunLaunch(ticket, toLane, agent, promptContext, useWorktrees, model, undefined, queuedEntry)
    return launchOnMachine(launch, machineRef)
  }
  const launches = laneHandoffs.map(({ ticket }) =>
    runsTicketScripts ? buildScriptLaunch(ticket, toLane) : withRebuildAtTurn(projectPath, agentLaunchFor(ticket, undeliveredAtLaunch), agentLaunchFor)
  )
  const machineRefs = launches.map(({ launch }) => launch.machine ?? LOCAL_MACHINE)
  const remotePaths = machines.remotePathsFor(projectPath, machineRefs)
  const remoteHostLabels = machineRefs.map((machineRef) => (isRemoteMachine(machineRef) ? machines.labelOf(machineRef) : undefined))
  const ticketHost = ticketMachinesHost(remoteHostLabels)
  const needsPolling = Boolean(ticketHost) || runsTicketScripts
  const orchestratorLane = needsPolling ? { ...toLane, orchestratorPollActive: true } : toLane
  const boardContext = orchestratorPromptContext(store.board(projectPath), projectPath, terminal, store.state.defaultAgentOrchestratorPrompt ?? '', store.ticketTracker)
  const generatedContext = { ...boardContext, projectName: store.projectName(projectPath), placement: { ticketHost }, ticketsRunScripts: runsTicketScripts }
  const readOrchestratorFiles = () => Promise.all([
    store.readLaneMarkdownContext(projectPath, toLane, 'orchestrator'),
    store.lanesWithAgentFileText(projectPath, generatedContext.lanes)
  ])
  const buildOrchestrator = async () => {
    const [additionalContext, lanesWithAgentFileText] = await readOrchestratorFiles()
    return buildOrchestratorLaunch(
      orchestratorLane,
      launches,
      orchestratorChoice.agent,
      { ...generatedContext, additionalContext, lanesWithAgentFileText },
      orchestratorChoice.model
    )
  }
  const orchestrator = startsOrchestratorAgent ? buildOrchestrator() : undefined
  const scripts = scriptLaunchOf(toLane.id, plan, laneHandoffs.map(({ ticket }) => ticket))
  const launchHandoffs = () => store.autoRunLane(
    projectPath,
    toLane.id,
    terminal.id,
    terminal.label,
    launches,
    useWorktrees,
    orchestrator,
    LOCAL_MACHINE,
    remotePaths,
    undefined,
    savedSessionWindows,
    true,
    (failure) => store.noteFailedHandoffs(projectPath, laneHandoffs, failure),
    scripts,
    {
      isRequested,
      orchestratorPlace: { agentId: orchestratorChoice.agent.id, isOnOtherMachine: isRemoteMachine(orchestratorMachineRef) },
      onTicketDropped: (droppedTicket, reason) => refuseTickets([droppedTicket], () => reason),
      onTicketFailure: (failedTicket, failure) => {
        const failedHandoff = laneHandoffs.find(({ ticket }) => ticket.id === failedTicket.id)
        if (failedHandoff) store.noteFailedQueuedHandoff(projectPath, failedHandoff, failure)
      }
    }
  )
  const launch = store.withClaimedLane(projectPath, toLane.id, launchHandoffs)
  void launch.then((launched) => {
    if (launched) store.notice = joinNotices(store.notice, skippedNotice)
  })
  return laneHandoffs
}

export async function startFullAutoHandoffs(store: ProjectsStore, requestedHandoffs: ProjectHandoffs[]): Promise<void> {
  const projectHandoffs = withoutHeldTickets(store, requestedHandoffs)
  const requestedKeys = requestedHandoffs.flatMap(({ handoffs }) => handoffLaunchKeys(handoffs))
  const launchKeys = projectHandoffs.flatMap(({ handoffs }) => handoffLaunchKeys(handoffs))
  unmarkLaunching(store, requestedKeys.filter((key) => !launchKeys.includes(key)))
  if (projectHandoffs.length === 0) return
  const underWayKeys = new Set<string>()
  markLaunching(store, launchKeys)
  try {
    await useMachinesStore().loadOnce().catch(() => undefined)
    for (const { projectPath, handoffs } of projectHandoffs) {
      for (const groupedHandoffs of groupByLaunch(handoffs)) {
        const underWay = await launchHandoffGroup(store, projectPath, groupedHandoffs)
        for (const key of handoffLaunchKeys(underWay)) underWayKeys.add(key)
      }
    }
  } finally {
    unmarkLaunching(store, launchKeys.filter((key) => !underWayKeys.has(key)))
  }
}

const reportedTabLiveness = async (terminalId: string, title: string | undefined): Promise<TabLiveness> => {
  if (!title) return 'gone'
  const liveness = await phase999Api.terminalTabsAlive(terminalId, [title]).catch((): TabLiveness[] => [])
  return liveness?.[0] ?? 'unknown'
}

interface OrchestratorPlace {
  agentId: string
  isOnOtherMachine: boolean
}

const headlessOrchestratorLiveness = async (path: string, run: HeadlessOrchestratorRun | undefined): Promise<TabLiveness> => {
  if (!run || isScriptRun(run)) return 'gone'
  try {
    return (await isOrchestratorAlive(path, run)) ? 'alive' : 'gone'
  } catch {
    return 'unknown'
  }
}

const sessionOrchestratorLiveness = async (
  terminalId: string,
  title: string | undefined,
  place: OrchestratorPlace | undefined
): Promise<TabLiveness> => {
  const titleLiveness = await reportedTabLiveness(terminalId, title)
  if (!title || !place || titleLiveness === 'alive') return titleLiveness
  const processLiveness = await phase999Api
    .orchestratorAlive(title, place.agentId, place.isOnOtherMachine)
    .catch((): TabLiveness => 'unknown')
  return processLiveness === 'unknown' ? titleLiveness : processLiveness
}

const requestedOrchestratorLiveness = async (
  store: ProjectsStore,
  { path, laneId, targetId }: { path: string; laneId: string; targetId: string },
  title: string | undefined,
  place: OrchestratorPlace | undefined
): Promise<TabLiveness> => {
  const sessionLiveness = await sessionOrchestratorLiveness(targetId, title, place)
  if (sessionLiveness === 'alive') return 'alive'
  const headlessLiveness = await headlessOrchestratorLiveness(path, store.headlessOrchestratorRun(path, laneId))
  return headlessLiveness === 'gone' ? sessionLiveness : headlessLiveness
}

export const tabLiveness = async (terminalId: string, title: string | undefined): Promise<TabLiveness> => {
  if (!title) return 'gone'
  try {
    const liveness = await phase999Api.terminalTabsAlive(terminalId, [title])
    return liveness?.[0] === 'alive' ? 'alive' : 'gone'
  } catch {
    return 'unknown'
  }
}

export const originSpaceId = async (): Promise<number | undefined> => {
  const spaceId = await phase999Api.activeSpaceId().catch(() => null)
  return spaceId ?? undefined
}

const leadLaunchesInFlight = new Set<string>()

const claimLeadLaunch = (path: string, wantsLead: boolean): boolean => {
  if (!wantsLead || leadLaunchesInFlight.has(path)) return false
  leadLaunchesInFlight.add(path)
  return true
}

const releaseLeadLaunch = (path: string, claimed: boolean) => {
  if (claimed) leadLaunchesInFlight.delete(path)
}

const LEAD_ALREADY_RUNNING_NOTE = ' The Lead orchestrator was already running.'

const ORCHESTRATOR_NOT_OPENED_NOTE = " (no orchestrator tab opened: couldn't check for an open one)"

const orchestratorNoteFor = (liveness: TabLiveness, launchedOnMachine: string): string => {
  if (liveness === 'alive') return ' (handed to the lane orchestrator already open)'
  if (liveness === 'unknown') return ` plus an orchestrator tab${launchedOnMachine} (couldn't check for an open one)`
  return ` plus an orchestrator tab${launchedOnMachine}`
}

const orchestratorScriptNoteFor = (isAlreadyRunning: boolean): string =>
  isAlreadyRunning ? ' (its orchestrator script is still running, so it was not started again)' : ' plus the orchestrator script'

const orchestratorScriptOnlyNotice = (isAlreadyRunning: boolean, laneName: string, terminalLabel: string): string =>
  isAlreadyRunning
    ? `The ${laneName} orchestrator script is still running, so it was not started again.`
    : `Auto Run opened the orchestrator script in ${terminalLabel}.`

const orchestratorOnlyNotice = (liveness: TabLiveness, laneName: string, terminalLabel: string, launchedOnMachine: string): string => {
  if (liveness === 'alive') return `The ${laneName} orchestrator is already open in ${terminalLabel}.`
  const uncheckedNote = liveness === 'unknown' ? " (couldn't check for an open one)" : ''
  return `Auto Run opened the orchestrator in ${terminalLabel}${launchedOnMachine}${uncheckedNote}.`
}

export const withRebuildAtTurn = (
  projectPath: string,
  entry: AutoRunLaunchEntry,
  launchFor: (ticket: Ticket, undeliveredAnswers: Question[], queuedEntry: AutoRunLaunchEntry) => AutoRunLaunchEntry
): AutoRunLaunchEntry => ({
  ...entry,
  rebuiltFor: async (ticket) => launchFor(ticket, await undeliveredTicketAgentAnswers(projectPath), entry)
})

export interface StartQueueing {
  isRequested?: boolean
  orchestratorPlace?: OrchestratorPlace
  onTicketDropped?: (ticket: Ticket, reason: string) => void
  onTicketFailure?: (ticket: Ticket, failure: LaunchFailure) => void
}

interface LaunchPlace {
  path: string
  laneId: string
  targetId: string
  useWorktrees: boolean
  remotePaths: Record<string, string>
}

const machineRefOf = ({ launch }: AutoRunLaunchEntry) => launch.machine ?? LOCAL_MACHINE

const startingRun = (
  { ticket, launch, agentId, sessionId, scriptRunId }: AutoRunLaunchEntry,
  { path, laneId, targetId, useWorktrees, remotePaths }: LaunchPlace,
  startedAt: string,
  spaceId: number | undefined
): TicketAgentRun => {
  const remoteMachine = isRemoteMachine(launch.machine ?? LOCAL_MACHINE) ? launch.machine : undefined
  const remotePath = remoteMachine ? remotePaths[remoteMachine] : undefined
  const localCwd = useWorktrees ? ticket.worktreePath ?? path : path
  const cwd = remotePath ? homeRelativeRemotePath(remotePath) : localCwd
  return {
    at: startedAt,
    startedAt,
    laneId,
    output: '',
    status: 'running',
    mode: 'terminal',
    sessionId,
    cwd,
    agentId,
    terminalId: targetId,
    tabTitle: launch.title,
    host: remoteMachine,
    spaceId,
    ...(scriptRunId && { runner: 'script', runId: scriptRunId })
  }
}

const launchedRunsUpdate = (
  launches: AutoRunLaunchEntry[],
  runDirectories: string[],
  runByTicketId: Map<string, TicketAgentRun>,
  useWorktrees: boolean
) => {
  const updatedAt = new Date().toISOString()
  const launchedByTicketId = new Map(launches.map((entry, index) => [entry.ticket.id, { entry, runDirectory: runDirectories[index] }]))
  const withRunIn = (ticket: Ticket, directory: string): Ticket => {
    const launchedRun = runByTicketId.get(ticket.id)
    const runIsOurs = launchedRun !== undefined && isSameRun(ticket, launchedRun)
    if (!runIsOurs || !ticket.agentRun) return ticket
    return { ...ticket, agentRun: { ...ticket.agentRun, cwd: directory, launchedAt: updatedAt } }
  }
  return (board: ProjectBoard): ProjectBoard => ({
    ...board,
    tickets: board.tickets.map((ticket) => {
      const launched = launchedByTicketId.get(ticket.id)
      if (!launched) return ticket
      const { entry, runDirectory } = launched
      const worktreePath = isRemoteMachine(machineRefOf(entry)) ? entry.ticket.worktreePath : runDirectory
      const placement = { branchName: entry.launch.branchName, worktreePath }
      const placed = useWorktrees ? withWorktreePlacement(ticket, placement, updatedAt) : ticket
      return withRunIn(placed, runDirectory)
    })
  })
}

const failedRunsUpdate = (launches: AutoRunLaunchEntry[], runByTicketId: Map<string, TicketAgentRun>, reason: string) => {
  const at = new Date().toISOString()
  const runBeforeLaunch = new Map(launches.map(({ ticket }) => [ticket.id, ticket.agentRun]))
  return (board: ProjectBoard): ProjectBoard => ({
    ...board,
    tickets: board.tickets.map((ticket) => {
      const launchedRun = runByTicketId.get(ticket.id)
      if (!launchedRun) return ticket
      const isUntouched = ticket.agentRun?.startedAt === runBeforeLaunch.get(ticket.id)?.startedAt
      if (!isUntouched && !isSameRun(ticket, launchedRun)) return ticket
      const failedRun: TicketAgentRun = {
        ...launchedRun,
        at,
        status: 'failed',
        succeeded: false,
        sessionId: undefined,
        output: reason
      }
      return { ...ticket, agentRun: failedRun }
    })
  })
}

const launchFailureOf = (error: unknown): LaunchFailure => ({
  reason: errorMessage(error),
  canPass: error instanceof PassingLaunchError
})

const fetchOnce = async (path: string) => {
  const { passingFailure } = await phase999Api.fetchOrigin(path)
  if (passingFailure) throw new PassingLaunchError(passingFailure)
}

interface QueuedLaunchSettings {
  place: LaunchPlace
  sessionWindows?: SessionWindowChoice
  needsFullAuto: boolean
  runsScripts: boolean
  onTicketDropped?: (ticket: Ticket, reason: string) => void
  onTicketFailure: (ticket: Ticket, failure: LaunchFailure) => void
}

const launchAtTurn = async (
  store: ProjectsStore,
  queuedEntry: AutoRunLaunchEntry,
  { place, sessionWindows, runsScripts, onTicketFailure }: QueuedLaunchSettings,
  ticket: Ticket,
  onLaunched: () => void
): Promise<boolean> => {
  const { path, laneId, targetId, useWorktrees, remotePaths } = place
  const currentEntry = { ...queuedEntry, ticket }
  const spaceId = await originSpaceId()
  const run = startingRun(currentEntry, place, new Date().toISOString(), spaceId)
  const runByTicketId = new Map([[ticket.id, run]])
  await store.updateBoardForHandoff(path, agentRunsUpdate(runByTicketId))
  const ticketScript = runsScripts ? { laneId, runsTickets: true, runsOrchestrator: false, ticketIds: [ticket.id] } : undefined
  try {
    const { launch } = (await queuedEntry.rebuiltFor?.(ticket)) ?? currentEntry
    const { runDirectories } = await openSessionTabs(
      path,
      targetId,
      [launch],
      useWorktrees,
      undefined,
      LOCAL_MACHINE,
      remotePaths,
      undefined,
      sessionWindows,
      true,
      ticketScript,
      true
    )
    onLaunched()
    await store.updateBoardForHandoff(path, launchedRunsUpdate([currentEntry], runDirectories, runByTicketId, useWorktrees))
    return true
  } catch (error) {
    const failure = launchFailureOf(error)
    await store.updateBoardForHandoff(path, failedRunsUpdate([currentEntry], runByTicketId, failure.reason))
    onTicketFailure(ticket, failure)
    return false
  }
}

const queuedStartOf = (store: ProjectsStore, queuedEntry: AutoRunLaunchEntry, settings: QueuedLaunchSettings): QueuedStart => {
  const { ticket, launch, sessionId } = queuedEntry
  const { path, laneId } = settings.place
  const scriptTabTitle = settings.runsScripts ? launch.title : undefined
  return {
    projectPath: path,
    ticketId: ticket.id,
    laneId,
    entry: { ticketId: ticket.id, laneId, sessionId, scriptTabTitle },
    lastRunStartedAt: ticket.agentRun?.startedAt,
    restoredAt: ticket.restoredAt,
    needsFullAuto: settings.needsFullAuto,
    onDropped: settings.onTicketDropped && ((reason) => settings.onTicketDropped?.(ticket, reason)),
    start: (currentTicket, onLaunched) => launchAtTurn(store, queuedEntry, settings, currentTicket, onLaunched)
  }
}

const NOTHING_QUEUED: JoinedStarts = { joinedIds: new Set(), startingCount: 0 }

const waitingSentence = (waitingCount: number): string => {
  if (waitingCount === 0) return ''
  return ` ${waitingCount} ${waitingCount === 1 ? 'is' : 'are'} waiting to start.`
}

const startingWords = (startingCount: number, totalCount: number, runnerNoun: string): string => {
  const total = plural(totalCount, runnerNoun)
  return startingCount === totalCount ? total : `${startingCount} of ${total}`
}

// With worktrees on, each ticket records the branch and worktree it now
// lives on, so its card and later prompts point at where the work is.
export async function autoRunLane(
  store: ProjectsStore,
  path: string,
  laneId: string,
  targetId: string,
  terminalLabel: string,
  launches: AutoRunLaunchEntry[],
  useWorktrees: boolean,
  orchestrator?: TerminalTab | Promise<TerminalTab>,
  orchestratorMachine: string = LOCAL_MACHINE,
  remotePaths: Record<string, string> = {},
  leadOrchestrator?: TerminalTab,
  sessionWindows?: SessionWindowChoice,
  isHandoff?: boolean,
  onFailure?: (failure: LaunchFailure) => void,
  scripts?: LaneScriptLaunch,
  queueing?: StartQueueing
): Promise<boolean> {
  const isRequested = queueing?.isRequested ?? false
  const isFullAutoHandoff = Boolean(isHandoff) && !isRequested
  const updateBoard = isHandoff ? store.updateBoardForHandoff : store.updateBoard
  const waitsForTurn = (entry: AutoRunLaunchEntry) => queueing !== undefined && !isRemoteMachine(machineRefOf(entry))
  const queuedLaunches = launches.filter(waitsForTurn)
  const directLaunches = launches.filter((entry) => !waitsForTurn(entry))
  const directKeys = launchKeysIn(laneId, directLaunches.map(({ ticket }) => ticket))
  const queuedKeys = launchKeysIn(laneId, queuedLaunches.map(({ ticket }) => ticket))
  markLaunching(store, [...directKeys, ...queuedKeys])
  const claimsLead = claimLeadLaunch(path, Boolean(leadOrchestrator))
  // Recorded before any tab opens, so a session that dies straight away
  // still leaves its id behind to resume from.
  const startedAt = new Date().toISOString()
  const spaceId = await originSpaceId()
  const place = { path, laneId, targetId, useWorktrees, remotePaths }
  const runsOf = (entries: AutoRunLaunchEntry[]) =>
    new Map(entries.map((entry) => [entry.ticket.id, startingRun(entry, place, startedAt, spaceId)]))
  const directRuns = runsOf(directLaunches)
  let unopenedLaunches = launches
  try {
    if (directRuns.size > 0) await updateBoard(path, agentRunsUpdate(directRuns))
    if (useWorktrees && queuedLaunches.length > 0) await fetchOnce(path)
    const directTabs = directLaunches.map((entry) => entry.launch)
    const builtOrchestrator = await orchestrator
    const lane = store.board(path).lanes.find((boardLane) => boardLane.id === laneId)
    const runsAllLocal = ![orchestratorMachine, ...launches.map(machineRefOf)].some(isRemoteMachine)
    const canReuseOrchestrator = (runsAllLocal || isRequested) && lane !== undefined
    const checkLiveness = () =>
      isRequested
        ? requestedOrchestratorLiveness(store, { path, laneId, targetId }, builtOrchestrator?.title, queueing?.orchestratorPlace)
        : tabLiveness(targetId, builtOrchestrator?.title)
    const orchestratorLiveness = canReuseOrchestrator ? await checkLiveness() : 'gone'
    const mayBeOpen = orchestratorLiveness === 'alive' || (isRequested && orchestratorLiveness === 'unknown')
    const orchestratorLaunch = mayBeOpen ? undefined : builtOrchestrator
    const launchesLead = claimsLead && !(await isLeadOrchestratorRunning(store, path).catch(() => false))
    const leadOrchestratorLaunch = launchesLead ? leadOrchestrator : undefined
    const wantsOrchestratorScript = scripts?.runsOrchestrator ?? false
    const isScriptAlreadyRunning =
      wantsOrchestratorScript && lane !== undefined && (await isOrchestratorScriptRunning(lane, path, store.headlessOrchestratorRun(path, laneId)))
    const runsOrchestratorScript = wantsOrchestratorScript && !isScriptAlreadyRunning
    const runsDirectScripts = Boolean(scripts?.runsTickets) && directLaunches.length > 0
    const opensScripts = scripts !== undefined && (runsDirectScripts || runsOrchestratorScript)
    const scriptLaunch = opensScripts ? { ...scripts, runsTickets: runsDirectScripts, runsOrchestrator: runsOrchestratorScript } : undefined
    const launchesOnOrchestratorMachine = Boolean(orchestratorLaunch || leadOrchestratorLaunch)
    const launchedOrchestratorMachine = launchesOnOrchestratorMachine ? orchestratorMachine : LOCAL_MACHINE
    const opensOnlyOrchestrators = launches.length === 0 && (builtOrchestrator !== undefined || wantsOrchestratorScript)
    const canOpenNothing = opensOnlyOrchestrators || queuedLaunches.length > 0
    const hasNothingToOpen = canOpenNothing && directLaunches.length === 0 && !launchesOnOrchestratorMachine && !runsOrchestratorScript
    const { runDirectories } = hasNothingToOpen
      ? { runDirectories: [] }
      : await openSessionTabs(
          path,
          targetId,
          directTabs,
          useWorktrees,
          orchestratorLaunch,
          launchedOrchestratorMachine,
          remotePaths,
          leadOrchestratorLaunch,
          sessionWindows,
          isHandoff,
          scriptLaunch
        )
    unopenedLaunches = queuedLaunches
    const laneName = lane?.name ?? laneId
    const queueSettings: QueuedLaunchSettings = {
      place,
      sessionWindows,
      needsFullAuto: isFullAutoHandoff,
      runsScripts: scripts?.runsTickets ?? false,
      onTicketDropped: isRequested ? queueing?.onTicketDropped : undefined,
      onTicketFailure: queueing?.onTicketFailure ?? ((ticket, failure) => store.noteFailedStart(path, laneId, ticket, failure))
    }
    unmarkLaunching(store, queuedKeys)
    const { joinedIds, startingCount: queuedStartingCount } =
      queuedLaunches.length > 0
        ? await joinStartQueue(store, queuedLaunches.map((entry) => queuedStartOf(store, entry, queueSettings)))
        : NOTHING_QUEUED
    unopenedLaunches = []
    const ignoredTickets = queuedLaunches.map(({ ticket }) => ticket).filter(({ id }) => !joinedIds.has(id))
    for (const ticket of ignoredTickets) queueSettings.onTicketDropped?.(ticket, agentStartingReason(ticket.number, laneName))
    const ignoredNotice = alreadyWaitingNotice(ignoredTickets, laneName)
    const waitingNote = waitingSentence(joinedIds.size - queuedStartingCount)
    const tabWord = launches.length === 1 ? 'tab' : 'tabs'
    const worktreeNote = useWorktrees ? ', one worktree each' : ''
    const orchestratorOnMachine = remoteMachinesNote([orchestratorMachine])
    const isLeftUnchecked = mayBeOpen && orchestratorLiveness === 'unknown'
    const launchedOrchestratorNote = isLeftUnchecked ? ORCHESTRATOR_NOT_OPENED_NOTE : orchestratorNoteFor(orchestratorLiveness, orchestratorOnMachine)
    const orchestratorAgentNote = builtOrchestrator ? launchedOrchestratorNote : ''
    const orchestratorNote = wantsOrchestratorScript ? orchestratorScriptNoteFor(isScriptAlreadyRunning) : orchestratorAgentNote
    const machineNote = remoteMachinesNote(directLaunches.map(machineRefOf))
    const leadLaunchNote = launchesLead ? ' Opened a Lead orchestrator tab.' : LEAD_ALREADY_RUNNING_NOTE
    const leadNote = leadOrchestrator ? leadLaunchNote : ''
    if (opensOnlyOrchestrators) {
      const orchestratorNotice = wantsOrchestratorScript
        ? orchestratorScriptOnlyNotice(isScriptAlreadyRunning, laneName, terminalLabel)
        : orchestratorOnlyNotice(orchestratorLiveness, laneName, terminalLabel, orchestratorOnMachine)
      store.notice = `${orchestratorNotice}${leadNote}`
      return true
    }
    const launchedPlace = `${orchestratorNote} in ${terminalLabel}${machineNote}${worktreeNote}.`
    const acceptedTickets = launches.map(({ ticket }) => ticket).filter((ticket) => !ignoredTickets.includes(ticket))
    const startingCount = directLaunches.length + queuedStartingCount
    const startingAgents = startingWords(startingCount, acceptedTickets.length, scripts?.runsTickets ? 'script' : 'agent')
    const openedNotice = `Auto Run opened ${launches.length} ${tabWord}${launchedPlace}${leadNote}`
    const queuedNotice = `Auto Run is starting ${startingAgents}${launchedPlace}${waitingNote}${leadNote}`
    const autoRunNotice = queuedLaunches.length > 0 ? queuedNotice : openedNotice
    const acceptedNumbers = acceptedTickets.map(({ number }) => `#${number}`).join(', ')
    const handoffNotice = `Full auto: ${acceptedNumbers} → ${laneName}${waitingNote && `.${waitingNote}`}`
    const startedNotice = isFullAutoHandoff ? handoffNotice : autoRunNotice
    const isAllIgnored = launches.length > 0 && acceptedTickets.length === 0
    store.notice = joinNotices(isAllIgnored ? null : startedNotice, ignoredNotice)
    if (directLaunches.length > 0) await updateBoard(path, launchedRunsUpdate(directLaunches, runDirectories, directRuns, useWorktrees))
    return true
  } catch (error) {
    const failure = launchFailureOf(error)
    // An earlier lane's success line would read as this lane's result.
    store.notice = null
    try {
      await updateBoard(path, failedRunsUpdate(unopenedLaunches, runsOf(unopenedLaunches), failure.reason))
    } finally {
      if (onFailure) onFailure(failure)
      else store.error = failure.reason
    }
    return false
  } finally {
    unmarkLaunching(store, [...directKeys, ...launchKeysIn(laneId, unopenedLaunches.map(({ ticket }) => ticket))])
    releaseLeadLaunch(path, claimsLead)
  }
}

interface HeadlessLaunchSettings {
  path: string
  laneId: string
  agentId: string
  model: string
  spaceId: number | undefined
  useWorktrees: boolean
  runsScripts: boolean
  hasFailedOrchestrator: boolean
}

const headlessPromptOf = ({ prompt, orchestratorFailedPrompt }: HeadlessAutoRunEntry, hasFailedOrchestrator: boolean) =>
  hasFailedOrchestrator && orchestratorFailedPrompt ? orchestratorFailedPrompt : prompt

const worktreeAtTurn = async (
  store: ProjectsStore,
  path: string,
  entry: HeadlessAutoRunEntry,
  run: TicketAgentRun
): Promise<string> => {
  const { ticket, branchName } = entry
  const request = { number: ticket.number, branchName }
  const { worktreePaths } = await phase999Api.prepareTicketWorktrees(path, [request], undefined, true)
  const runByTicketId = new Map([[ticket.id, run]])
  const launches = headlessOrchestratorEntries([entry])
  await store.updateBoardForHandoff(path, launchedRunsUpdate(launches, worktreePaths, runByTicketId, true))
  return worktreePaths[0]
}

const headlessQueuedStart = (store: ProjectsStore, queuedEntry: HeadlessAutoRunEntry, settings: HeadlessLaunchSettings): QueuedStart => {
  const { path, laneId, agentId, model, spaceId, useWorktrees, runsScripts, hasFailedOrchestrator } = settings
  const agent = findAgent(availableAgents(store.state), agentId)
  const sessionId = runsScripts ? undefined : newAgentSessionId(agent)
  const scriptRunId = runsScripts ? crypto.randomUUID() : undefined
  const runAtTurn = async (ticket: Ticket, onSent: () => void): Promise<void> => {
    const entry = (await queuedEntry.rebuiltFor?.(ticket)) ?? { ...queuedEntry, ticket }
    const isStillInLane = store.board(path).tickets.some(({ id, laneId: currentLaneId }) => id === ticket.id && currentLaneId === laneId)
    if (!isStillInLane) return
    const turn: HeadlessTurn = {
      prepareDirectory: useWorktrees ? (run) => worktreeAtTurn(store, path, entry, run) : undefined,
      onSent,
      onNeverStarted: (failure) => store.noteFailedStart(path, laneId, ticket, failure)
    }
    if (scriptRunId) return store.runTicketScript(path, ticket, laneId, { spaceId, runId: scriptRunId, turn })
    const prompt = headlessPromptOf(entry, hasFailedOrchestrator)
    const { sessionName } = entry
    return store.runTicketAgent(path, ticket, agentId, prompt, { model, sessionName, spaceId, sessionId, turn })
  }
  const { ticket: queuedTicket } = queuedEntry
  return {
    projectPath: path,
    ticketId: queuedTicket.id,
    laneId,
    entry: { ticketId: queuedTicket.id, laneId, sessionId, scriptRunId },
    lastRunStartedAt: queuedTicket.agentRun?.startedAt,
    restoredAt: queuedTicket.restoredAt,
    needsFullAuto: false,
    start: (ticket, onLaunched, onRunEnded) =>
      new Promise((resolve, reject) => {
        const onSent = () => {
          onLaunched()
          resolve(true)
        }
        const run = runAtTurn(ticket, onSent)
        run.finally(onRunEnded).then(() => resolve(true), reject)
      })
  }
}

export async function autoRunLaneHeadless(
  store: ProjectsStore,
  path: string,
  laneId: string,
  agentId: string,
  model: string,
  entries: HeadlessAutoRunEntry[],
  useWorktrees: boolean,
  orchestrator?: HeadlessOrchestratorLaunch,
  leadOrchestrator?: HeadlessOrchestratorLaunch,
  scripts?: LaneScriptLaunch,
  waitsForTurns = false
): Promise<boolean> {
  const alreadyRunning = entries.filter(({ ticket }) => store.agentRunning[ticket.id]).map(({ ticket }) => ticket)
  const startable = entries.filter(({ ticket }) => !store.agentRunning[ticket.id])
  const laneName = store.board(path).lanes.find((lane) => lane.id === laneId)?.name ?? laneId
  const skippedNotice = skippedRunsNotice(alreadyRunning, laneName)
  const waitsForTurn = ({ machine = LOCAL_MACHINE }: HeadlessAutoRunEntry) => waitsForTurns && !isRemoteMachine(machine)
  const queuedEntries = startable.filter(waitsForTurn)
  const directEntries = startable.filter((entry) => !waitsForTurn(entry))
  const queuedKeys = launchKeysIn(laneId, queuedEntries.map(({ ticket }) => ticket))
  const directKeys = launchKeysIn(laneId, directEntries.map(({ ticket }) => ticket))
  let launchingKeys = [...directKeys, ...queuedKeys]
  markLaunching(store, launchingKeys)
  const claimsLead = claimLeadLaunch(path, Boolean(leadOrchestrator))
  const startsAnOrchestrator = orchestrator !== undefined || Boolean(scripts?.runsOrchestrator)
  const startsOnlyOrchestrators = entries.length === 0 && startsAnOrchestrator
  try {
    if (startable.length === 0 && !startsOnlyOrchestrators) {
      store.notice = skippedNotice
      return false
    }
    const spaceId = await originSpaceId()
    const machines = useMachinesStore()
    const startableMachines = startable.map(({ machine = LOCAL_MACHINE }) => machine)
    const orchestratorMachines = [orchestrator, leadOrchestrator].flatMap((launch) => (launch ? [launch.machine] : []))
    await assertMachinesReachable([...startableMachines, ...orchestratorMachines])
    const cwdByTicketId = new Map<string, string>()
    if (useWorktrees) {
      if (queuedEntries.length > 0) await fetchOnce(path)
      for (const [machineRef, machineEntries] of groupByMachine(directEntries)) {
        const remote = machines.remoteTarget(path, machineRef)
        const worktreePaths = await store.placeInTicketWorktrees(path, machineEntries, remote)
        machineEntries.forEach(({ ticket }, index) => cwdByTicketId.set(ticket.id, worktreePaths[index]))
      }
    }
    const orchestratorAgentStart = orchestrator ? await headlessOrchestratorStart(store, path, laneId, orchestrator) : undefined
    const orchestratorScriptStart = scripts?.runsOrchestrator
      ? await headlessOrchestratorScriptStart(store, path, laneId, scripts.ticketIds)
      : undefined
    const orchestratorStart = orchestratorScriptStart ?? orchestratorAgentStart
    const leadStart = await headlessLeadOrchestratorStart(store, path, leadOrchestrator, claimsLead)
    const hasFailedOrchestrator = Boolean(orchestratorStart?.failure)
    const runsScripts = scripts?.runsTickets ?? false
    for (const entry of directEntries) {
      const { ticket, sessionName, machine = LOCAL_MACHINE } = entry
      const cwd = cwdByTicketId.get(ticket.id)
      if (runsScripts) {
        void store.runTicketScript(path, ticket, laneId, { cwd, spaceId })
        continue
      }
      const remote = machines.remoteTarget(path, machine)
      const ticketPrompt = headlessPromptOf(entry, hasFailedOrchestrator)
      void store.runTicketAgent(path, ticket, agentId, ticketPrompt, { model, cwd, remote, sessionName, spaceId })
    }
    unmarkLaunching(store, queuedKeys)
    launchingKeys = directKeys
    const queueSettings = { path, laneId, agentId, model, spaceId, useWorktrees, runsScripts, hasFailedOrchestrator }
    const queuedStarts = queuedEntries.map((entry) => headlessQueuedStart(store, entry, queueSettings))
    const { joinedIds, startingCount: queuedStartingCount } =
      queuedStarts.length > 0 ? await joinStartQueue(store, queuedStarts) : NOTHING_QUEUED
    const ignoredTickets = queuedEntries.map(({ ticket }) => ticket).filter(({ id }) => !joinedIds.has(id))
    const acceptedCount = startable.length - ignoredTickets.length
    const startingCount = directEntries.length + queuedStartingCount
    const runnerNoun = runsScripts ? 'headless script' : 'headless run'
    const worktreeNote = useWorktrees ? ', one worktree each' : ''
    const machineNote = remoteMachinesNote(startable.map(({ machine = LOCAL_MACHINE }) => machine))
    const orchestratorNote = orchestratorStart?.note ?? ''
    const launchedPlace = `${orchestratorNote}${machineNote}${worktreeNote}.`
    const waitingNote = waitingSentence(joinedIds.size - queuedStartingCount)
    const queuedNotice = `Auto Run is starting ${startingWords(startingCount, acceptedCount, runnerNoun)}${launchedPlace}${waitingNote}`
    const directNotice = `Auto Run started ${plural(startable.length, runnerNoun)}${launchedPlace}`
    const acceptedNotice = acceptedCount > 0 ? queuedNotice : null
    const ticketRunsNotice = queuedEntries.length > 0 ? acceptedNotice : directNotice
    const orchestratorNotice = orchestratorStart ? headlessOrchestratorOnlyNotice(orchestratorStart, laneName) : null
    const startedNotice = startsOnlyOrchestrators ? orchestratorNotice : ticketRunsNotice
    const leadNote = leadStart.note.trim()
    store.notice = joinNotices(startedNotice, leadNote, skippedNotice, alreadyWaitingNotice(ignoredTickets, laneName))
    const failures = [orchestratorStart?.failure, leadStart.failure].filter(Boolean)
    if (failures.length > 0) store.error = failures.join(' ')
    return true
  } catch (error) {
    store.error = errorMessage(error)
    store.notice = null
    return false
  } finally {
    unmarkLaunching(store, launchingKeys)
    releaseLeadLaunch(path, claimsLead)
  }
}

const remoteOfRun = (path: string, run: Pick<HeadlessOrchestratorRun, 'host'>) =>
  useMachinesStore().remoteTarget(path, run.host ?? LOCAL_MACHINE)

const runningOrchestratorIds = async (path: string, run: HeadlessOrchestratorRun): Promise<string[]> =>
  phase999Api.runningBackgroundAgents(path, run.agentId, remoteOfRun(path, run))

export const isOrchestratorAlive = async (path: string, run: HeadlessOrchestratorRun | undefined): Promise<boolean> => {
  if (run?.status !== 'running') return false
  if (isScriptRun(run)) return isHeadlessScriptRunning(run)
  if (!run.backgroundId) return false
  const runningIds = await runningOrchestratorIds(path, run)
  return runningIds.includes(run.backgroundId)
}

export async function startHeadlessOrchestrator(
  store: ProjectsStore,
  path: string,
  laneId: string,
  launch: HeadlessOrchestratorLaunch
): Promise<HeadlessOrchestratorRun> {
  const { machine, ...backgroundLaunch } = launch
  const remote = useMachinesStore().remoteTarget(path, machine)
  const startedAt = new Date().toISOString()
  const start = await phase999Api
    .startBackgroundAgent(path, backgroundLaunch, remote)
    .catch((error: unknown) => ({ started: false, backgroundId: undefined, output: errorMessage(error) }))
  const run: HeadlessOrchestratorRun = {
    agentId: launch.agentId,
    backgroundId: start.backgroundId,
    sessionName: launch.sessionName,
    startedAt,
    at: new Date().toISOString(),
    status: start.started ? 'running' : 'failed',
    output: start.output,
    host: remote?.machine
  }
  await store.saveHeadlessOrchestratorRun(path, laneId, run)
  return run
}

interface HeadlessOrchestratorStart {
  note: string
  failure?: string
  wasAlreadyRunning?: boolean
  isScript?: boolean
}

const headlessOrchestratorOnlyNotice = (start: HeadlessOrchestratorStart, laneName: string): string | null => {
  if (start.failure) return null
  if (start.isScript) {
    return start.wasAlreadyRunning
      ? `The ${laneName} orchestrator is still running, so its script was not started.`
      : 'Auto Run started the headless orchestrator script.'
  }
  if (start.wasAlreadyRunning) return `The ${laneName} headless orchestrator is already running.`
  return 'Auto Run started the headless orchestrator.'
}

const headlessOrchestratorStart = async (
  store: ProjectsStore,
  path: string,
  laneId: string,
  launch: HeadlessOrchestratorLaunch
): Promise<HeadlessOrchestratorStart> => {
  const previousRun = store.headlessOrchestratorRun(path, laneId)
  try {
    const alreadyRunning = await isOrchestratorAlive(path, previousRun)
    if (alreadyRunning) return { note: ' (handed to the headless orchestrator already running)', wasAlreadyRunning: true }
  } catch (error) {
    return { note: '', failure: `Headless orchestrator not started: could not check the one already on this lane: ${errorMessage(error)}` }
  }
  const run = await startHeadlessOrchestrator(store, path, laneId, launch)
  if (run.status === 'running') return { note: ' plus a headless orchestrator' }
  return { note: '', failure: `Headless orchestrator did not start: ${run.output}` }
}

const headlessOrchestratorScriptStart = async (
  store: ProjectsStore,
  path: string,
  laneId: string,
  ticketIds: string[]
): Promise<HeadlessOrchestratorStart> => {
  const lane = boardLaneById(store.board(path), laneId)
  if (!lane) return { note: '', isScript: true, failure: 'Orchestrator script not started: its lane is no longer on the board.' }
  try {
    const headlessRun = store.headlessOrchestratorRun(path, laneId)
    const isScriptRunning = await isOrchestratorScriptRunning(lane, path, headlessRun)
    const alreadyRunning = isScriptRunning || (await isOrchestratorAlive(path, headlessRun))
    if (alreadyRunning) {
      const note = ' (its orchestrator is still running, so the script was not started)'
      return { note, isScript: true, wasAlreadyRunning: true }
    }
  } catch (error) {
    return { note: '', isScript: true, failure: `Orchestrator script not started: could not check for one already running: ${errorMessage(error)}` }
  }
  await startHeadlessOrchestratorScript(store, path, lane, ticketIds)
  return { note: ' plus the orchestrator script', isScript: true }
}

const headlessLeadOrchestratorStart = async (
  store: ProjectsStore,
  path: string,
  launch: HeadlessOrchestratorLaunch | undefined,
  claimsLead: boolean
): Promise<HeadlessOrchestratorStart> => {
  if (!launch) return { note: '' }
  if (!claimsLead) return { note: LEAD_ALREADY_RUNNING_NOTE }
  try {
    const alreadyRunning = await isLeadOrchestratorRunning(store, path)
    if (alreadyRunning) return { note: LEAD_ALREADY_RUNNING_NOTE }
  } catch (error) {
    return { note: '', failure: `Lead orchestrator not started: could not check the one already running: ${errorMessage(error)}` }
  }
  const run = await startHeadlessOrchestrator(store, path, LEAD_ORCHESTRATOR_RUN_KEY, launch)
  if (run.status === 'running') return { note: ' Started a headless Lead orchestrator.' }
  return { note: '', failure: `Lead orchestrator did not start: ${run.output}` }
}

export interface TabCheck {
  openTabs: OpenTab[]
  hasFailedCheck: boolean
}

export const checkTabsAmong = async (titles: string[]): Promise<TabCheck> => {
  let hasFailedCheck = false
  const tabsByTerminal = TERMINAL_TARGETS.map(async ({ id: terminalId }) => {
    try {
      const liveness = await phase999Api.terminalTabsAlive(terminalId, titles, true)
      const openTitles = titles.filter((_title, index) => liveness?.[index] === 'alive')
      return openTitles.map((title) => ({ terminalId, title }))
    } catch {
      hasFailedCheck = true
      return []
    }
  })
  const openTabs = (await Promise.all(tabsByTerminal)).flat()
  return { openTabs, hasFailedCheck }
}

const leadSessionIn = (projectPath: string, place: Pick<OpenSession, 'tab' | 'machineRef'>): OpenSession => ({
  key: LEAD_ORCHESTRATOR_RUN_KEY,
  owner: { kind: 'lead', projectPath },
  name: 'Running',
  ...place
})

const headlessLeadSession = async (store: ProjectsStore, path: string): Promise<OpenSession | undefined> => {
  const headlessRun = store.headlessOrchestratorRun(path, LEAD_ORCHESTRATOR_RUN_KEY)
  const isHeadlessAlive = await isOrchestratorAlive(path, headlessRun)
  return isHeadlessAlive ? leadSessionIn(path, { machineRef: headlessRun?.host }) : undefined
}

export async function leadLeftAfterTabClosed(store: ProjectsStore, path: string): Promise<OpenSession | undefined> {
  try {
    return await headlessLeadSession(store, path)
  } catch {
    const uncheckedRun = store.headlessOrchestratorRun(path, LEAD_ORCHESTRATOR_RUN_KEY)
    return leadSessionIn(path, { machineRef: uncheckedRun?.host })
  }
}

export async function runningLeadSession(
  store: ProjectsStore,
  path: string,
  tabCheck: Promise<TabCheck> = checkTabsAmong([leadOrchestratorTabTitle(path)])
): Promise<OpenSession | undefined> {
  const leadTitle = leadOrchestratorTabTitle(path)
  const { openTabs, hasFailedCheck } = await tabCheck
  const tab = openTabs.find((openTab) => openTab.title === leadTitle)
  if (tab) return leadSessionIn(path, { tab })
  const headlessSession = await headlessLeadSession(store, path)
  if (headlessSession) return headlessSession
  if (hasFailedCheck) throw new Error('a terminal did not list its tabs, so one may already be running.')
  return undefined
}

export async function isLeadOrchestratorRunning(store: ProjectsStore, path: string): Promise<boolean> {
  const leadSession = await runningLeadSession(store, path)
  return leadSession !== undefined
}

export type LeadOrchestratorLaunch =
  | { headless: HeadlessOrchestratorLaunch }
  | { tab: TerminalTab; terminalId: string; machine: string; remotePaths: Record<string, string> }

const launchLead = async (store: ProjectsStore, path: string, launch: LeadOrchestratorLaunch): Promise<OpenSession> => {
  if ('headless' in launch) {
    await assertMachinesReachable([launch.headless.machine])
    const run = await startHeadlessOrchestrator(store, path, LEAD_ORCHESTRATOR_RUN_KEY, launch.headless)
    if (run.status !== 'running') throw new Error(run.output)
    return leadSessionIn(path, { machineRef: run.host })
  }
  const { tab, terminalId, machine, remotePaths } = launch
  const sessionWindows = knownSessionWindows(store.boardPreferences(path).sessionWindows)
  await openSessionTabs(path, terminalId, [], false, undefined, machine, remotePaths, tab, sessionWindows)
  return leadSessionIn(path, { tab: { terminalId, title: leadOrchestratorTabTitle(path) } })
}

export async function startLeadOrchestrator(
  store: ProjectsStore,
  path: string,
  launch: LeadOrchestratorLaunch
): Promise<OpenSession> {
  const claimsLead = claimLeadLaunch(path, true)
  if (!claimsLead) throw new Error('one is already starting.')
  try {
    const runningLead = await runningLeadSession(store, path)
    if (runningLead) {
      store.notice = LEAD_ALREADY_RUNNING_NOTE.trim()
      return runningLead
    }
    const startedLead = await launchLead(store, path, launch)
    store.notice = 'Lead orchestrator started.'
    return startedLead
  } finally {
    releaseLeadLaunch(path, claimsLead)
  }
}

export type AgentEnd =
  | { ended: true }
  | { ended: false; cause: 'still-running' | 'machine-silent' | 'other'; reason: string }

const machineSilentOrOther = (host: string | undefined) => (host && isRemoteMachine(host) ? 'machine-silent' : 'other')

const endHeadlessOrchestratorScript = async (
  store: ProjectsStore,
  path: string,
  laneId: string,
  runId: string
): Promise<AgentEnd> => {
  try {
    const stop = await phase999Api.stopLaneScript(runId)
    if (stop.outcome === 'failed') return { ended: false, cause: 'still-running', reason: stop.error ?? 'unknown error' }
    const run = store.headlessOrchestratorRun(path, laneId)
    const isStillMarkedRunning = run?.runId === runId && run.status === 'running'
    if (isStillMarkedRunning) {
      await store.saveHeadlessOrchestratorRun(path, laneId, { ...run, status: 'stopped', at: new Date().toISOString() })
    }
    return { ended: true }
  } catch (error) {
    return { ended: false, cause: 'other', reason: errorMessage(error) }
  }
}

export async function endHeadlessOrchestrator(store: ProjectsStore, path: string, laneId: string): Promise<AgentEnd> {
  const run = store.headlessOrchestratorRun(path, laneId)
  if (run?.runId && run.status === 'running') return endHeadlessOrchestratorScript(store, path, laneId, run.runId)
  if (!run?.backgroundId || run.status !== 'running') return { ended: true }
  try {
    const stop = await phase999Api.stopBackgroundAgent(path, run.agentId, run.backgroundId, remoteOfRun(path, run))
    if (!stop.stopped) return { ended: false, cause: 'other', reason: stop.output }
  } catch (error) {
    return { ended: false, cause: machineSilentOrOther(run.host), reason: errorMessage(error) }
  }
  try {
    await store.saveHeadlessOrchestratorRun(path, laneId, { ...run, status: 'stopped', at: new Date().toISOString() })
    return { ended: true }
  } catch (error) {
    return { ended: false, cause: 'other', reason: errorMessage(error) }
  }
}

export async function stopHeadlessOrchestrator(store: ProjectsStore, path: string, laneId: string): Promise<void> {
  const end = await endHeadlessOrchestrator(store, path, laneId)
  if (!end.ended) store.error = `Headless orchestrator did not stop: ${end.reason}`
}

const reconcileOrchestratorScript = async (
  store: ProjectsStore,
  path: string,
  laneId: string,
  run: HeadlessOrchestratorRun,
  startedAt: number
): Promise<void> => {
  if (run.status !== 'running') return
  const endedRun = await endedOrchestratorScriptRun(run, Date.now(), startedAt)
  const storedRun = store.headlessOrchestratorRun(path, laneId)
  const isStillMarkedRunning = storedRun?.runId === run.runId && storedRun?.status === 'running'
  if (endedRun && isStillMarkedRunning) await store.saveHeadlessOrchestratorRun(path, laneId, endedRun)
}

const reconcileHeadlessOrchestrators = async (store: ProjectsStore, path: string, startedAt: number): Promise<void> => {
  const runsByLaneId = store.boardPreferences(path).headlessOrchestrators ?? {}
  for (const [laneId, run] of Object.entries(runsByLaneId)) {
    if (isScriptRun(run)) {
      await reconcileOrchestratorScript(store, path, laneId, run, startedAt)
      continue
    }
    if (run.status !== 'running' || !run.backgroundId) continue
    const runningIds = await runningOrchestratorIds(path, run).catch(() => undefined)
    const hasEnded = runningIds !== undefined && !runningIds.includes(run.backgroundId)
    if (hasEnded) await store.saveHeadlessOrchestratorRun(path, laneId, { ...run, status: 'ended', at: new Date().toISOString() })
  }
}

export async function placeInTicketWorktrees(
  store: ProjectsStore,
  path: string,
  entries: HeadlessAutoRunEntry[],
  remote?: RemoteTarget
): Promise<string[]> {
  const requests = entries.map(({ ticket, branchName }) => ({ number: ticket.number, branchName }))
  const { worktreePaths } = await phase999Api.prepareTicketWorktrees(path, requests, remote)
  const updatedAt = new Date().toISOString()
  const placementEntries = entries.map(({ ticket, branchName }, index) => {
    const worktreePath = remote ? ticket.worktreePath : worktreePaths[index]
    const placement = { branchName, worktreePath }
    return [ticket.id, placement] as const
  })
  const placementByTicketId = new Map(placementEntries)
  await store.updateBoard(path, (board) => ({
    ...board,
    tickets: board.tickets.map((ticket) => {
      const placement = placementByTicketId.get(ticket.id)
      return placement ? withWorktreePlacement(ticket, placement, updatedAt) : ticket
    })
  }))
  return worktreePaths
}

// A queued ticket may have moved on (or been dragged away) while it waited;
// only the ones still in the destination lane launch, as they are now.
export function startDeferredHandoffs(store: ProjectsStore, runKey: string): void {
  const deferred = takeDeferredHandoffs(runKey)
  if (!deferred) return
  const board = getBoard(store.state, deferred.projectPath)
  const stillInLane = deferred.handoffs.flatMap((handoff) => {
    const currentTicket = board.tickets.find((ticket) => ticket.id === handoff.ticket.id)
    const isSameStay = currentTicket?.laneId === handoff.toLane.id && currentTicket.restoredAt === handoff.ticket.restoredAt
    return isSameStay ? [{ ...handoff, ticket: currentTicket }] : []
  })
  const toLane = boardLaneById(board, deferred.handoffs[0].toLane.id)
  if (!toLane) {
    unmarkLaunching(store, handoffLaunchKeys(deferred.handoffs))
    const requestedHandoffs = stillInLane.filter(({ startRequest }) => startRequest)
    for (const handoff of requestedHandoffs) void store.refuseRequestedStart(deferred.projectPath, handoff, LANE_NOT_IN_WORKFLOW_REASON)
    store.parkHandoffs(deferred.projectPath, stillInLane.filter(({ startRequest }) => !startRequest))
    return
  }
  const stillWaiting = stillInLane
    .filter(({ ticket, startRequest }) => startRequest !== undefined || isFullAuto(ticket, toLane))
    .map((handoff) => ({ ...handoff, toLane }))
  const waitingKeys = new Set(handoffLaunchKeys(stillWaiting))
  unmarkLaunching(store, handoffLaunchKeys(deferred.handoffs).filter((key) => !waitingKeys.has(key)))
  if (stillWaiting.length === 0) return
  void store.startFullAutoHandoffs([{ projectPath: deferred.projectPath, handoffs: stillWaiting }])
}

const remoteNextLanePick = (board: ProjectBoard, ticketId: string, agentRun: TicketAgentRun): string | undefined => {
  const ticketNow = board.tickets.find((entry) => entry.id === ticketId)
  if (ticketNow?.laneId !== agentRun.laneId) return undefined
  const runLane = boardLaneById(board, agentRun.laneId)
  const routedLaneIds = routedNextLaneRules(ticketNow, runLane, board).map((row) => row.laneId)
  return reportedNextLaneId(agentRun.output, routedLaneIds)
}

export interface TicketAgentRunOptions {
  model?: string
  cwd?: string
  remote?: RemoteTarget
  sessionName?: string
  spaceId?: number
  sessionId?: string
  turn?: HeadlessTurn
}

// The lane is captured at start, not read back at the end: the ticket may be
// dragged to another column mid-run, and the record should say which lane's
// prompt actually produced the output. Run always starts a fresh session.
export async function runTicketAgent(
  store: ProjectsStore,
  projectPath: string,
  ticket: Ticket,
  agentId: string,
  prompt: string,
  { model = ticket.model, cwd, remote, sessionName, spaceId, sessionId: queuedSessionId, turn }: TicketAgentRunOptions = {}
): Promise<void> {
  if (store.agentRunning[ticket.id]) return
  const board = store.board(projectPath)
  const currentTicket = board.tickets.find((entry) => entry.id === ticket.id) ?? ticket
  const { skipped } = splitRunnable([currentTicket], currentTicket.laneId)
  if (skipped.length > 0) {
    const laneName = board.lanes.find((lane) => lane.id === currentTicket.laneId)?.name ?? currentTicket.laneId
    store.notice = skippedRunsNotice(skipped, laneName)
    return
  }
  store.agentRunning[ticket.id] = true
  if (!turn) {
    store.error = null
    store.notice = `Agent running on #${ticket.number}…`
  }
  const agent = findAgent(availableAgents(store.state), agentId)
  const startedAt = new Date().toISOString()
  const newSessionId = turn ? queuedSessionId : newAgentSessionId(agent)
  const appRun = newSessionId ? undefined : { runId: crypto.randomUUID(), appStartedAt: await appStartedAt().catch(() => undefined) }
  const runningRecord: TicketAgentRun = {
    at: startedAt,
    startedAt,
    laneId: currentTicket.laneId,
    output: '',
    status: 'running',
    mode: 'headless',
    sessionId: newSessionId,
    ...appRun,
    cwd: cwd ?? (remote?.remotePath ? homeRelativeRemotePath(remote.remotePath) : projectPath),
    agentId: agent.id,
    attempts: 1,
    host: remote?.machine,
    spaceId
  }
  const storedTicket = () => store.board(projectPath).tickets.find((entry) => entry.id === ticket.id)
  const isStillThisRun = () => {
    const stored = storedTicket()
    return stored?.agentRun?.status === 'running' && isSameRun(stored, runningRecord)
  }
  let runDirectory = cwd
  const sendRun = async () => {
    if (turn?.prepareDirectory) runDirectory = await turn.prepareDirectory(runningRecord)
    if (turn) await killSettled(store, ticket.id)
    if (turn && !isStillThisRun()) return undefined
    const sentRun = phase999Api.runTicketAgent(projectPath, agentId, prompt, model, runningRecord.sessionId, runDirectory, remote, sessionName, appRun?.runId)
    turn?.onSent()
    return sentRun
  }
  const removeUnusedSession = async () => {
    const stored = storedTicket()
    if (!stored?.agentRun || !isSameRun(stored, runningRecord)) return
    const unsentRun = { ...stored.agentRun, sessionId: undefined, output: KILLED_BEFORE_START_OUTPUT }
    await store.saveAgentRunKeepingError(projectPath, ticket.id, unsentRun)
  }
  try {
    if (turn) await store.saveAgentRunKeepingError(projectPath, ticket.id, runningRecord)
    else await store.updateTicket(projectPath, ticket.id, { agentRun: runningRecord })
    // A run that throws is still recorded as a failed run, so an older
    // success in this lane stops showing its checkmark.
    const result = await sendRun().catch((error: unknown) => ({
      output: errorMessage(error),
      succeeded: false,
      blocked: false,
      attempts: 1,
      killed: false,
      neverStarted: !hasLostConnection(error)
    }))
    if (!result) return await removeUnusedSession()
    const hasNeverStarted = 'neverStarted' in result && result.neverStarted
    const sessionId = hasNeverStarted ? undefined : runningRecord.sessionId
    const wasKilledWithoutSession = Boolean(result.killed) && !sessionId
    const output = wasKilledWithoutSession ? joinOutputs(result.output, KILLED_WITHOUT_SESSION_OUTPUT) : result.output
    const agentRun: TicketAgentRun = {
      ...runningRecord,
      cwd: runDirectory ?? runningRecord.cwd,
      sessionId,
      at: new Date().toISOString(),
      output,
      succeeded: result.succeeded,
      status: result.killed ? 'interrupted' : finishedRunStatus(result),
      attempts: result.attempts ?? 1
    }
    if (turn && hasNeverStarted) {
      await store.saveAgentRunKeepingError(projectPath, ticket.id, agentRun)
      turn.onNeverStarted({ reason: result.output, canPass: false })
      return
    }
    const laneBeforeSave = storedTicket()?.laneId
    const appliesRemotePick = Boolean(remote) && result.succeeded
    const boardAfterRun = store.board(projectPath)
    const remotePick = appliesRemotePick ? remoteNextLanePick(boardAfterRun, ticket.id, agentRun) : undefined
    const nextLanePatch = remotePick ? { moveToLaneId: remotePick } : {}
    await store.updateTicket(projectPath, ticket.id, { agentRun, ...nextLanePatch }, result.succeeded)
    if (result.killed) return
    if (result.blocked) {
      store.error = `Agent on #${ticket.number} is blocked — see the ticket's last run.`
      return
    }
    if (!result.succeeded) {
      store.error = `Agent run on #${ticket.number} failed — see the ticket's last run.`
      return
    }
    // A Move to notice from that save is newer news than "finished".
    const movedOnCompletion = storedTicket()?.laneId !== laneBeforeSave
    if (!movedOnCompletion) store.notice = `Agent finished #${ticket.number}.`
  } catch (error) {
    store.error = errorMessage(error)
  } finally {
    store.agentRunning[ticket.id] = false
  }
}

const killFailureNotice = (ticket: Ticket, reason: string) => {
  const attempt = isScriptRun(ticket.agentRun) ? 'stop the script' : 'kill the agent'
  return `Couldn't ${attempt} on #${ticket.number}: ${reason.replace(/\.$/, '')}. The run is still marked running.`
}

const STARTED_BEFORE_APP_REASON = 'it started before Phase999 was last opened, so its process is no longer tracked'

const STARTED_ELSEWHERE_REASON = 'it was started from another running copy of Phase999, so kill it there'

const stopHeadlessAgentRun = async (run: TicketAgentRun, runId: string): Promise<AgentSessionKill> => {
  const thisAppStartedAt = await appStartedAt()
  if (run.appStartedAt === thisAppStartedAt) return phase999Api.stopHeadlessAgentRun(runId)
  const startedBeforeApp = Date.parse(run.startedAt ?? run.at) < thisAppStartedAt
  return { outcome: 'failed', error: startedBeforeApp ? STARTED_BEFORE_APP_REASON : STARTED_ELSEWHERE_REASON }
}

const endRunProcess = (projectPath: string, run: TicketAgentRun) => {
  if (isScriptRun(run) && run.runId) return phase999Api.stopLaneScript(run.runId)
  if (!run.sessionId && run.runId) return stopHeadlessAgentRun(run, run.runId)
  const remote = run.host ? { machine: run.host } : undefined
  return phase999Api.killTicketAgentRun(projectPath, run.sessionId ?? '', remote)
}

export async function saveRunAsKilled(store: ProjectsStore, projectPath: string, ticket: Ticket): Promise<void> {
  const run = ticket.agentRun
  if (!run) return
  const at = new Date().toISOString()
  const isStillThisRun = (entry: Ticket) => isSameRun(entry, run) && entry.agentRun?.status === 'running'
  await store.updateBoard(projectPath, (board) => ({
    ...board,
    tickets: board.tickets.map((entry) =>
      entry.id === ticket.id && isStillThisRun(entry) ? { ...entry, agentRun: killedRun(run, at) } : entry
    )
  }))
}

export async function endTicketAgentRun(
  store: ProjectsStore,
  projectPath: string,
  ticket: Ticket,
  onProcessEnded: () => void = () => undefined
): Promise<AgentEnd> {
  const run = ticket.agentRun
  if (!run || !canEndRunProcess(run)) return { ended: false, cause: 'other', reason: 'its run has no session id' }
  if (store.agentKilling[ticket.id]) return { ended: false, cause: 'other', reason: 'it is already being ended' }
  store.agentKilling[ticket.id] = true
  try {
    const kill = await endRunProcess(projectPath, run)
    if (kill.outcome === 'failed') {
      const unsignalledCause = run.sessionId ? machineSilentOrOther(run.host) : 'other'
      const cause = kill.isStillRunning ? 'still-running' : unsignalledCause
      return { ended: false, cause, reason: kill.error ?? 'unknown error' }
    }
    onProcessEnded()
    await saveRunAsKilled(store, projectPath, ticket)
    return { ended: true }
  } catch (error) {
    return { ended: false, cause: 'other', reason: errorMessage(error) }
  } finally {
    store.agentKilling[ticket.id] = false
  }
}

export async function killTicketAgentRun(store: ProjectsStore, projectPath: string, ticket: Ticket): Promise<void> {
  if (!hasKillableAgentRun(ticket) || store.agentKilling[ticket.id]) return
  store.error = null
  const currentLaneId = () => store.board(projectPath).tickets.find((entry) => entry.id === ticket.id)?.laneId
  let laneIdBeforeSave: string | undefined
  const end = await endTicketAgentRun(store, projectPath, ticket, () => (laneIdBeforeSave = currentLaneId()))
  if (!end.ended) {
    store.error = killFailureNotice(ticket, end.reason)
    return
  }
  const movedAfterKill = currentLaneId() !== laneIdBeforeSave
  const killedNotice = isScriptRun(ticket.agentRun) ? `Script on #${ticket.number} stopped.` : `Agent on #${ticket.number} killed.`
  store.notice = movedAfterKill && store.notice ? `${killedNotice} ${store.notice}` : killedNotice
}

export function noteAgentRetry(store: ProjectsStore, retry: AgentRetryEvent): void {
  const boards = Object.values(store.state.boards ?? {})
  const tickets = boards.flatMap((board) => board.tickets)
  const ticket = tickets.find((entry) => retry.sessionId && entry.agentRun?.sessionId === retry.sessionId)
  const ticketLabel = ticket ? `#${ticket.number}` : 'a ticket'
  const delaySeconds = Math.round(retry.delayMs / 1000)
  const delayLabel = delaySeconds >= 60 ? `${Math.round(delaySeconds / 60)} min` : `${delaySeconds} s`
  store.notice = `Agent on ${ticketLabel} interrupted — retrying in ${delayLabel} (${retry.attempt}/${retry.of})`
}

// Asks each terminal once for all its candidate tabs. A terminal that
// can't answer leaves its runs to the stale threshold.
export async function tabLivenessFor(board: ProjectBoard, candidates: Ticket[]): Promise<Record<string, TabLiveness>> {
  const terminalCandidates = candidates.filter((ticket) => ticket.agentRun?.mode === 'terminal')
  const ticketsByTerminal = new Map<string, Ticket[]>()
  for (const ticket of terminalCandidates) {
    const terminalId = ticket.agentRun?.terminalId ?? ''
    const group = ticketsByTerminal.get(terminalId) ?? []
    group.push(ticket)
    ticketsByTerminal.set(terminalId, group)
  }
  const livenessByTicketId: Record<string, TabLiveness> = {}
  for (const [terminalId, tickets] of ticketsByTerminal) {
    const titles = tickets.map((ticket) => runTabTitle(board, ticket))
    const liveness = await phase999Api
      .terminalTabsAlive(terminalId, titles)
      .catch((): TabLiveness[] => titles.map(() => 'unknown'))
    tickets.forEach((ticket, index) => {
      livenessByTicketId[ticket.id] = liveness[index] ?? 'unknown'
    })
  }
  return livenessByTicketId
}

const sessionCheckableAgentIds = new Set(
  availableAgents({})
    .filter(agentSupportsResume)
    .map((agent) => agent.id)
)

const checkableSessionId = ({ agentRun: run }: Ticket): string | undefined => {
  const isLocalTerminalRun = run?.status === 'running' && run.mode === 'terminal' && !run.host
  const hasFinishedLaunching = run?.launchedAt !== undefined
  const hasCheckableAgent = sessionCheckableAgentIds.has(run?.agentId ?? DEFAULT_AGENT.id)
  return isLocalTerminalRun && hasFinishedLaunching && hasCheckableAgent && isUuid(run.sessionId) ? run.sessionId : undefined
}

const checkLocalSessions = async (store: ProjectsStore): Promise<Record<string, TabLiveness>> => {
  const sessionIds = Object.values(store.state.boards ?? {}).flatMap((board) =>
    board.tickets.flatMap((ticket) => {
      const sessionId = checkableSessionId(ticket)
      const isBeingKilled = store.agentKilling[ticket.id]
      return sessionId && !isBeingKilled ? [sessionId] : []
    })
  )
  if (sessionIds.length === 0) return {}
  const liveness = await phase999Api.agentSessionsAlive(sessionIds).catch((): TabLiveness[] => [])
  return Object.fromEntries(sessionIds.map((sessionId, index) => [sessionId, liveness[index] ?? 'unknown']))
}

// On app start, then on a timer: a run still marked running whose process
// or tab is gone becomes interrupted. Full auto needs nothing else to
// pause — a dead agent never moves its ticket, so no handoff fires — only
// the notice saying why the chain stopped.
export async function reconcileAgentRuns(store: ProjectsStore): Promise<void> {
  const startedAt = await appStartedAt()
  const checkedAt = Date.now()
  const livenessBySessionId = await checkLocalSessions(store)
  for (const projectPath of Object.keys(store.state.boards ?? {})) {
    await reconcileHeadlessOrchestrators(store, projectPath, startedAt)
    const board = getBoard(store.state, projectPath)
    const markedRunning = [...runningAgentRuns(board.tickets), ...leftLaneAgentRuns(board.tickets)]
    const candidates = markedRunning.filter((ticket) => !store.agentRunning[ticket.id])
    if (candidates.length === 0) continue
    const livenessByTicketId = await store.tabLivenessFor(board, candidates)
    const toInterrupt = runsToInterrupt(candidates, livenessByTicketId, checkedAt, startedAt, livenessBySessionId)
    const toCloseOut = runsToCloseOut(candidates, livenessByTicketId, checkedAt, startedAt, livenessBySessionId)
    const endedScripts = await endedScriptRuns(candidates, checkedAt, startedAt)
    if (toInterrupt.length === 0 && toCloseOut.length === 0 && endedScripts.size === 0) continue

    const at = new Date().toISOString()
    const endRunByTicketId = new Map<string, (run: TicketAgentRun) => TicketAgentRun>()
    for (const ticket of toInterrupt) endRunByTicketId.set(ticket.id, (run) => interruptedRun(run, at))
    for (const ticket of toCloseOut) endRunByTicketId.set(ticket.id, (run) => closedOutRun(run, at))
    for (const [ticketId, endedRun] of endedScripts) endRunByTicketId.set(ticketId, () => endedRun)
    const seenRunByTicketId = new Map(candidates.map((ticket) => [ticket.id, ticket.agentRun as TicketAgentRun]))
    const interruptedScripts = candidates.filter(({ id }) => endedScripts.get(id)?.status === 'interrupted')
    const laneIdBeforeEnding = new Map([...toInterrupt, ...interruptedScripts].map((ticket) => [ticket.id, ticket.laneId]))
    await store.updateBoard(projectPath, (currentBoard) => ({
      ...currentBoard,
      tickets: currentBoard.tickets.map((ticket) => {
        const endRun = endRunByTicketId.get(ticket.id)
        const seenRun = seenRunByTicketId.get(ticket.id)
        if (!endRun || !seenRun) return ticket
        const stillRunning = isSameRun(ticket, seenRun) && ticket.agentRun?.status === 'running'
        return stillRunning ? { ...ticket, agentRun: endRun(seenRun) } : ticket
      })
    }))
    const boardAfterEnding = getBoard(store.state, projectPath)
    const stayedInLane = ({ id, laneId }: Ticket) => laneIdBeforeEnding.get(id) === laneId
    const wasOnFullAuto = (ticket: Ticket) => {
      const visibleLane = boardLaneById(boardAfterEnding, ticket.laneId)
      return visibleLane ? isFullAuto(ticket, visibleLane) : Boolean(ticket.fullAuto)
    }
    const pausedTickets = boardAfterEnding.tickets.filter((ticket) => wasOnFullAuto(ticket) && stayedInLane(ticket))
    const pausedNumbers = pausedTickets.map((ticket) => `#${ticket.number}`)
    const pausedRunner = pausedTickets.every((ticket) => isScriptRun(ticket.agentRun)) ? 'script' : 'agent'
    if (pausedNumbers.length > 0) store.notice = `Full auto paused on ${pausedNumbers.join(', ')}: ${pausedRunner} interrupted`
  }
}

// Same session, same directory, in a tab someone can watch: the agent picks
// up its own transcript and checks git for what already landed.
export async function resumeTicketAgent(store: ProjectsStore, projectPath: string, ticket: Ticket): Promise<void> {
  const run = ticket.agentRun
  const agent = findAgent(availableAgents(store.state), run?.agentId ?? ticket.agentId)
  const storedTicket = () => store.board(projectPath).tickets.find(({ id }) => id === ticket.id) ?? ticket
  if (isInNoWorkflow(storedTicket())) return
  // Held across the openIn await (and disables Resume): a double click would
  // otherwise open two tabs resuming the same session.
  if (!run || !canResume(ticket, agent) || store.agentRunning[ticket.id]) return
  store.agentRunning[ticket.id] = true
  try {
    const trackerProblem = await store.ticketTrackerProblem('Agent')
    if (trackerProblem) {
      store.error = trackerProblem
      return
    }
    const hasLeftQueue = await leaveStartQueueToRun(store, projectPath, ticket)
    if (!hasLeftQueue || isInNoWorkflow(storedTicket())) return
    const trackerNotice = run.host ? '' : trackerCliNotice(store.ticketTracker ?? {})
    const resumePrompt = [RESUME_PROMPT, trackerNotice].filter(Boolean).join('\n\n')
    const command = agentResumeCommand(agent, run, resumePrompt)
    const terminal = resolveAutoRunTerminal(run.terminalId, useOpenInStore().selectedId)
    const ticketLane = currentLaneOf(getBoard(store.state, projectPath), ticket)
    const tabTitle = ticketTabTitle(ticket, ticketLane, run.sessionId)
    const remote = run.host ? { machine: run.host } : undefined
    const spaceId = await originSpaceId()
    const ranInTab = await store.openIn(projectPath, terminal.id, command, tabTitle, remote)
    if (!ranInTab) return
    const startedAt = new Date().toISOString()
    const resumedRun: TicketAgentRun = {
      ...run,
      at: startedAt,
      startedAt,
      launchedAt: startedAt,
      status: 'running',
      mode: 'terminal',
      succeeded: undefined,
      seenAt: undefined,
      terminalId: terminal.id,
      tabTitle,
      spaceId
    }
    await store.updateTicket(projectPath, ticket.id, { agentRun: resumedRun })
  } finally {
    store.agentRunning[ticket.id] = false
  }
}
