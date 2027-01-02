import { canGoToAgentTab } from './agents.js'
import type { HeadlessOrchestratorRun } from './autoRun.js'
import { ticketTabTitle } from './autoRun.js'
import {
  activeWorkflow,
  boardWorkflows,
  createNoWorkflowLane,
  currentLaneOf,
  getUnassignedLane,
  workflowLanes,
  type ProjectBoard,
  type WorkflowLane
} from './board.js'
import { isRemoteMachine } from './machines.js'
import { leadOrchestratorTabTitle, orchestratorTabTitle } from './orchestrator.js'
import type { Question } from './questions.js'
import { isScriptRun, type Ticket } from './tickets.js'

export interface OpenTab {
  terminalId: string
  title: string
}

export type SessionOwner =
  | { kind: 'lead'; projectPath: string }
  | { kind: 'lane'; projectPath: string; laneId: string; laneName: string }
  | { kind: 'ticket'; projectPath: string; ticketId: string; ticketNumber: number; runStartedAt?: string; runsScript?: boolean }

export interface OpenSession {
  key: string
  owner: SessionOwner
  name: string
  ticketNumber?: number
  laneName?: string
  tab?: OpenTab
  machineRef?: string
}

const remoteMachineRef = (machineRef: string | undefined): string | undefined =>
  machineRef && isRemoteMachine(machineRef) ? machineRef : undefined

export const lanesFurthestFirst = (board: ProjectBoard): WorkflowLane[] => {
  const active = activeWorkflow(board)
  const otherWorkflows = boardWorkflows(board).filter((workflow) => workflow.id !== active.id)
  const lanesByWorkflow = [active, ...otherWorkflows].map((workflow) => workflowLanes(board, workflow))
  const lanes = lanesByWorkflow.flatMap((workflowLaneList) => [...workflowLaneList].reverse())
  const laneById = new Map<string, WorkflowLane>()
  for (const lane of [...lanes, getUnassignedLane(board)]) {
    if (!laneById.has(lane.id)) laneById.set(lane.id, lane)
  }
  return [...laneById.values()]
}

const laneOwner = (projectPath: string, lane: WorkflowLane): SessionOwner => ({
  kind: 'lane',
  projectPath,
  laneId: lane.id,
  laneName: lane.name
})

const laneTabSessions = (
  lanes: WorkflowLane[],
  projectPath: string,
  openTabs: OpenTab[],
  defaultMachineRef: string | undefined
): Map<string, OpenSession> => {
  const listedTitles = new Set<string>()
  const sessionByLaneId = new Map<string, OpenSession>()
  for (const lane of lanes) {
    const title = orchestratorTabTitle(lane, projectPath)
    const tab = openTabs.find((openTab) => openTab.title === title)
    if (!tab || listedTitles.has(title)) continue
    listedTitles.add(title)
    const machineRef = remoteMachineRef(lane.orchestratorHost || defaultMachineRef)
    const owner = laneOwner(projectPath, lane)
    sessionByLaneId.set(lane.id, { key: `tab:${lane.id}`, owner, name: lane.name, tab, machineRef })
  }
  return sessionByLaneId
}

export const laneSessions = (
  board: ProjectBoard,
  projectPath: string,
  openTabs: OpenTab[],
  aliveRunByLaneId: Map<string, HeadlessOrchestratorRun>,
  defaultMachineRef?: string,
  onlyLaneId?: string
): OpenSession[] => {
  const lanes = lanesFurthestFirst(board).filter((lane) => !onlyLaneId || lane.id === onlyLaneId)
  const tabSessionByLaneId = laneTabSessions(lanes, projectPath, openTabs, defaultMachineRef)
  return lanes.flatMap((lane) => {
    const tabSession = tabSessionByLaneId.get(lane.id)
    const aliveRun = aliveRunByLaneId.get(lane.id)
    const headlessSession = aliveRun && {
      key: `headless:${lane.id}`,
      owner: laneOwner(projectPath, lane),
      name: lane.name,
      machineRef: remoteMachineRef(aliveRun.host)
    }
    return [tabSession, headlessSession].filter((session) => session !== undefined)
  })
}

export const runTabTitle = (board: ProjectBoard, ticket: Ticket): string => {
  const run = ticket.agentRun
  if (run?.tabTitle) return run.tabTitle
  const runLane = currentLaneOf(board, run ?? ticket)
  return ticketTabTitle(ticket, runLane)
}

const hasTerminalRun = (ticket: Ticket): boolean => ticket.agentRun?.mode === 'terminal'

export const sessionTabTitles = (board: ProjectBoard, projectPath: string): string[] => {
  const laneTitles = lanesFurthestFirst(board).map((lane) => orchestratorTabTitle(lane, projectPath))
  const ticketTitles = board.tickets.filter(hasTerminalRun).map((ticket) => runTabTitle(board, ticket))
  return [...new Set([...laneTitles, ...ticketTitles])]
}

const lastMovedAt = (ticket: Ticket): number => {
  const openVisit = ticket.laneVisits?.find((visit) => !visit.leftAt)
  return Date.parse(openVisit?.enteredAt ?? ticket.updatedAt ?? ticket.createdAt)
}

const byLastMovedFirst = (first: Ticket, second: Ticket): number =>
  lastMovedAt(second) - lastMovedAt(first) || second.number - first.number

export const ticketLanes = (board: ProjectBoard): WorkflowLane[] => [...lanesFurthestFirst(board), createNoWorkflowLane()]

export const ticketSessions = (board: ProjectBoard, projectPath: string, openTabs: OpenTab[], onlyLaneId?: string): OpenSession[] => {
  const laneById = new Map(ticketLanes(board).map((lane) => [lane.id, lane]))
  const unassignedLane = getUnassignedLane(board)
  const shownLaneOf = (ticket: Ticket): WorkflowLane => laneById.get(ticket.laneId) ?? unassignedLane
  const tickets = board.tickets.filter((ticket) => !onlyLaneId || shownLaneOf(ticket).id === onlyLaneId)
  const openTabOf = (ticket: Ticket): OpenTab | undefined => {
    const title = runTabTitle(board, ticket)
    return openTabs.find((openTab) => openTab.terminalId === ticket.agentRun?.terminalId && openTab.title === title)
  }
  return tickets.sort(byLastMovedFirst).flatMap((ticket) => {
    const run = ticket.agentRun
    if (!run) return []
    const tab = hasTerminalRun(ticket) ? openTabOf(ticket) : undefined
    const isRunningHeadless = !hasTerminalRun(ticket) && run.status === 'running'
    if (!tab && !isRunningHeadless) return []
    const owner: SessionOwner = {
      kind: 'ticket',
      projectPath,
      ticketId: ticket.id,
      ticketNumber: ticket.number,
      runStartedAt: run.startedAt,
      ...(isScriptRun(run) && { runsScript: true })
    }
    return [
      {
        key: ticket.id,
        owner,
        name: ticket.title,
        ticketNumber: ticket.number,
        laneName: onlyLaneId ? undefined : shownLaneOf(ticket).name,
        tab,
        machineRef: remoteMachineRef(run.host)
      }
    ]
  })
}

export const askingOrchestratorTabTitle = (
  board: ProjectBoard,
  { asker, laneId, projectPath }: Question
): string | undefined => {
  if (asker === 'lead') return leadOrchestratorTabTitle(projectPath)
  if (asker !== 'lane-orchestrator') return undefined
  const lane = lanesFurthestFirst(board).find(({ id }) => id === laneId)
  return lane && orchestratorTabTitle(lane, projectPath)
}

const askingTicketAgentTab = (board: ProjectBoard, { ticketId, sessionId }: Question): OpenTab | undefined => {
  const ticket = board.tickets.find(({ id }) => id === ticketId)
  const run = ticket?.agentRun
  const isAskersRun = sessionId !== undefined && run?.sessionId === sessionId
  if (!ticket || !isAskersRun || !canGoToAgentTab(ticket)) return undefined
  const { terminalId, tabTitle } = run
  return terminalId && tabTitle ? { terminalId, title: tabTitle } : undefined
}

export const askerTab = (board: ProjectBoard, question: Question, openTabs: OpenTab[]): OpenTab | undefined => {
  if (question.asker === 'ticket-agent') return askingTicketAgentTab(board, question)
  const title = askingOrchestratorTabTitle(board, question)
  return openTabs.find((openTab) => openTab.title === title)
}
