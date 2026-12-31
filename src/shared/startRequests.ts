import type { ProjectBoard } from './board.js'
import { laneRunner } from './laneRunner.js'
import { laneHasAgentWork } from './moveRules.js'
import type { SwimLane, Ticket } from './tickets.js'

export const LANE_NOT_IN_WORKFLOW_REASON = "The ticket's lane isn't in the board's open workflow."

export const agentRunningReason = (ticketNumber: number, laneName: string): string =>
  `An agent is already running for #${ticketNumber} in ${laneName}.`

export const agentStartingReason = (ticketNumber: number, laneName: string): string =>
  `An agent for #${ticketNumber} is already starting or waiting to start in ${laneName}.`

export const lastTabOpenReason = (ticketNumber: number, terminalLabel: string): string =>
  `The last agent's tab for #${ticketNumber} is still open in ${terminalLabel}.`

export const newerRunReason = (ticketNumber: number, laneName: string): string =>
  `#${ticketNumber} got another run while it waited to start in ${laneName}.`

export const takenOutOfQueueReason = (ticketNumber: number): string =>
  `The user took #${ticketNumber} out of the start queue.`

export const laneStartRefusal = (lane: SwimLane, agentFileHasText: boolean): string | undefined => {
  if (lane.closesTicket) return `${lane.name} closes tickets, so no agent runs there.`
  if (laneRunner(lane, 'agent') === 'script') return `${lane.name} runs a script for its tickets, not an agent.`
  return laneHasAgentWork(lane, agentFileHasText) ? undefined : `${lane.name} has no agent work.`
}

const runningSince = ({ agentRun }: Ticket): string | undefined =>
  agentRun?.status === 'running' ? agentRun.startedAt : undefined

export const withoutRefusalsOfStartedRuns = (before: ProjectBoard, after: ProjectBoard): ProjectBoard => {
  const refusedTickets = after.tickets.filter(({ startRefusal }) => startRefusal)
  if (refusedTickets.length === 0) return after
  const runningSinceBefore = new Map(before.tickets.map((ticket) => [ticket.id, runningSince(ticket)]))
  const hasStartedRun = (ticket: Ticket) => {
    const startedAt = runningSince(ticket)
    return startedAt !== undefined && startedAt !== runningSinceBefore.get(ticket.id)
  }
  const startedIds = new Set(refusedTickets.filter(hasStartedRun).map(({ id }) => id))
  if (startedIds.size === 0) return after
  const tickets = after.tickets.map((ticket) => (startedIds.has(ticket.id) ? { ...ticket, startRefusal: undefined } : ticket))
  return { ...after, tickets }
}
