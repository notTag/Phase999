import { ipcErrorMessage } from '@/shared/ipcError'
import { launchKey } from '@/shared/launchProblem'
import {
  agentRunningReason,
  agentStartingReason,
  boardLaneById,
  getBoard,
  heldTicketsText,
  isHeld,
  LANE_NOT_IN_WORKFLOW_REASON,
  laneStartRefusal,
  lastTabOpenReason,
  splitRunnable,
  type LaneHandoff,
  type StartRequest,
  type SwimLane,
  type Ticket
} from '@/shared/projectTypes'
import { ALL_RETRIES_USED, terminalHoldingTab } from '@/stores/launchRetries'
import type { ProjectsStore } from '@/stores/projects'
import type { AdoptedTicket } from '@/stores/ticketWaits'

interface PendingStart {
  projectPath: string
  ticketId: string
  ticketNumber: number
  startRequest: StartRequest
}

const storedTickets = (store: ProjectsStore, projectPath: string): Ticket[] => store.state.boards?.[projectPath]?.tickets ?? []

const ticketInRequestedLane = (
  store: ProjectsStore,
  { projectPath, ticketId, startRequest }: Omit<PendingStart, 'ticketNumber'>
): Ticket | undefined =>
  storedTickets(store, projectPath).find(({ id, laneId }) => id === ticketId && laneId === startRequest.laneId)

const pendingStartsOn = (store: ProjectsStore, projectPath: string): PendingStart[] =>
  storedTickets(store, projectPath).flatMap(({ id, number, startRequest }) =>
    startRequest ? [{ projectPath, ticketId: id, ticketNumber: number, startRequest }] : []
  )

export async function refuseRequestedStart(
  store: ProjectsStore,
  projectPath: string,
  { ticket, startRequest }: Pick<LaneHandoff, 'ticket' | 'startRequest'>,
  reason: string
): Promise<void> {
  if (!startRequest || !ticketInRequestedLane(store, { projectPath, ticketId: ticket.id, startRequest })) return
  try {
    const refused = await store.saveStartRefusal(projectPath, ticket.id, { ...startRequest, reason })
    if (refused && refused.moveHandoffs.length > 0) void store.startFullAutoHandoffs(refused.moveHandoffs)
  } catch (error) {
    store.error = `Couldn't save why no agent started for #${ticket.number}: ${ipcErrorMessage(error)}`
  }
}

const claimRequest = async (
  store: ProjectsStore,
  { projectPath, ticketId, ticketNumber, startRequest }: PendingStart
): Promise<AdoptedTicket | null> => {
  try {
    return await store.claimStartRequest(projectPath, ticketId, startRequest.id)
  } catch (error) {
    store.error = `Couldn't pick up the start request of #${ticketNumber}: ${ipcErrorMessage(error)}`
    return null
  }
}

const requestedLane = (store: ProjectsStore, { projectPath, startRequest }: PendingStart): SwimLane | undefined =>
  boardLaneById(getBoard(store.state, projectPath), startRequest.laneId)

const laneRefusal = async (store: ProjectsStore, pending: PendingStart): Promise<string | undefined> => {
  const lane = requestedLane(store, pending)
  if (!lane) return LANE_NOT_IN_WORKFLOW_REASON
  const agentFileContext = await store.readLaneMarkdownContext(pending.projectPath, lane, 'agent')
  return laneStartRefusal(lane, agentFileContext !== undefined)
}

const lastRunRefusal = async (store: ProjectsStore, pending: PendingStart, laneName: string): Promise<string | undefined> => {
  const { ticketId, ticketNumber, startRequest } = pending
  const isMarkedRunning = () => {
    const ticket = ticketInRequestedLane(store, pending)
    return ticket !== undefined && splitRunnable([ticket], startRequest.laneId).skipped.length > 0
  }
  if (isMarkedRunning()) await store.reconcileAgentRuns().catch(() => undefined)
  if (store.agentRunning[ticketId] || isMarkedRunning()) return agentRunningReason(ticketNumber, laneName)
  const lastRun = ticketInRequestedLane(store, pending)?.agentRun
  const openTerminal = lastRun?.laneId === startRequest.laneId ? await terminalHoldingTab(lastRun) : undefined
  return openTerminal ? lastTabOpenReason(ticketNumber, openTerminal) : undefined
}

const ticketRefusal = async (store: ProjectsStore, pending: PendingStart, laneName: string): Promise<string | undefined> => {
  const { projectPath, ticketId, ticketNumber, startRequest } = pending
  const ticket = ticketInRequestedLane(store, pending)
  if (ticket && isHeld(ticket, getBoard(store.state, projectPath))) return heldTicketsText([ticket])
  const requestKey = launchKey(ticketId, startRequest.laneId)
  if (store.launching[requestKey] || store.waitingToStart[requestKey]) return agentStartingReason(ticketNumber, laneName)
  store.launching[requestKey] = true
  const refusal = await lastRunRefusal(store, pending, laneName)
  if (refusal || !ticketInRequestedLane(store, pending)) delete store.launching[requestKey]
  return refusal
}

type RequestedHandoff = LaneHandoff & Required<Pick<LaneHandoff, 'startRequest'>>

interface RequestedStarts {
  projectPath: string
  handoffs: RequestedHandoff[]
}

const checkedHandoff = async (store: ProjectsStore, pending: PendingStart): Promise<RequestedHandoff | undefined> => {
  const { projectPath, ticketId, startRequest } = pending
  if (!ticketInRequestedLane(store, pending)) return undefined
  const laneName = requestedLane(store, pending)?.name ?? startRequest.laneId
  const refusal = (await laneRefusal(store, pending)) ?? (await ticketRefusal(store, pending, laneName))
  const ticket = ticketInRequestedLane(store, pending)
  if (!ticket) return undefined
  const toLane = requestedLane(store, pending)
  if (refusal || !toLane) {
    if (!refusal) delete store.launching[launchKey(ticketId, startRequest.laneId)]
    await store.refuseRequestedStart(projectPath, { ticket, startRequest }, refusal ?? LANE_NOT_IN_WORKFLOW_REASON)
    return undefined
  }
  delete store.launchRetries[ticketId]
  return { ticket, toLane, startRequest, retriesUsed: ALL_RETRIES_USED }
}

const pickUp = async (store: ProjectsStore, pending: PendingStart): Promise<RequestedHandoff | undefined> => {
  const claimed = await claimRequest(store, pending)
  if (!claimed) return undefined
  if (claimed.moveHandoffs.length > 0) void store.startFullAutoHandoffs(claimed.moveHandoffs)
  return checkedHandoff(store, pending)
}

const stillInLane = (store: ProjectsStore, { projectPath, handoffs }: RequestedStarts): RequestedStarts => {
  const currentHandoffs = handoffs.flatMap((handoff) => {
    const { startRequest, ticket: checkedTicket } = handoff
    const ticket = ticketInRequestedLane(store, { projectPath, ticketId: checkedTicket.id, startRequest })
    if (!ticket) delete store.launching[launchKey(checkedTicket.id, startRequest.laneId)]
    return ticket ? [{ ...handoff, ticket }] : []
  })
  return { projectPath, handoffs: currentHandoffs }
}

const pickUpOnce = async (store: ProjectsStore): Promise<void> => {
  const requestedStarts: RequestedStarts[] = []
  for (const projectPath of Object.keys(store.state.boards ?? {})) {
    const handoffs: RequestedHandoff[] = []
    for (const pending of pendingStartsOn(store, projectPath)) {
      const handoff = await pickUp(store, pending)
      if (handoff) handoffs.push(handoff)
    }
    if (handoffs.length > 0) requestedStarts.push({ projectPath, handoffs })
  }
  const currentStarts = requestedStarts.map((starts) => stillInLane(store, starts)).filter(({ handoffs }) => handoffs.length > 0)
  if (currentStarts.length > 0) void store.startFullAutoHandoffs(currentStarts)
}

let pickupQueue: Promise<void> = Promise.resolve()

export function pickUpStartRequests(store: ProjectsStore): Promise<void> {
  pickupQueue = pickupQueue.catch(() => undefined).then(() => pickUpOnce(store))
  return pickupQueue
}
