import { UNASSIGNED_LANE_ID } from './board.js'
import { fullAutoMayStart, laneHasAgentWork } from './moveRules.js'
import type { SwimLane, Ticket, TicketAgentRun } from './tickets.js'

export const LAUNCH_RETRY_DELAYS_MS = [60_000, 5 * 60_000, 15 * 60_000]
export const NO_AGENT_GRACE_MS = 2 * 60_000

export type LaunchProblem = 'waiting-to-start' | 'launch-failed' | 'no-agent-started'

export interface PendingLaunchRetry {
  retryNumber: number
  retryAt: number
  failedRunStartedAt: string
  failedStart?: { laneKey: string; laneName: string; number: number; reason: string }
}

export const autoRunKey = (projectPath: string, laneId: string) => `${projectPath}\n${laneId}`

export const launchKey = (ticketId: string, laneId: string) => `${ticketId}\n${laneId}`

export const isFailedLaunch = (run: TicketAgentRun | undefined): run is TicketAgentRun =>
  run?.mode === 'terminal' && run.status === 'failed' && !run.sessionId && run.exitCode === undefined

const openVisitEnteredAt = (ticket: Ticket): number | undefined => {
  const openVisit = ticket.laneVisits?.find((visit) => !visit.leftAt && visit.laneId === ticket.laneId)
  return openVisit && Date.parse(openVisit.enteredAt)
}

const runOfThisVisit = (ticket: Ticket, enteredAt: number | undefined): TicketAgentRun | undefined => {
  const run = ticket.agentRun
  if (run?.laneId !== ticket.laneId) return undefined
  if (run.status === 'running' || enteredAt === undefined) return run
  const startedAt = Date.parse(run.startedAt ?? run.at)
  return startedAt >= enteredAt ? run : undefined
}

export const launchProblemIn = (
  ticket: Ticket,
  lane: SwimLane | undefined,
  agentFileHasText: boolean,
  now: number
): LaunchProblem | undefined => {
  const expectsAgent = lane && fullAutoMayStart(ticket, lane) && !lane.closesTicket && laneHasAgentWork(lane, agentFileHasText)
  if (!expectsAgent) return undefined
  const enteredAt = openVisitEnteredAt(ticket)
  const run = runOfThisVisit(ticket, enteredAt)
  if (run) return isFailedLaunch(run) ? 'launch-failed' : undefined
  if (enteredAt === undefined || lane.id === UNASSIGNED_LANE_ID) return undefined
  return now - enteredAt > NO_AGENT_GRACE_MS ? 'no-agent-started' : undefined
}
