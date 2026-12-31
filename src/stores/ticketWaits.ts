import { ipcErrorMessage } from '@/shared/ipcError'
import { autoRunKey } from '@/shared/launchProblem'
import type { ProjectHandoffs, ProjectsStore } from '@/stores/projects'
import {
  boardLaneById,
  getBoard,
  heldTicketsText,
  fullAutoMayStart,
  isHeld,
  isWaiting,
  laneMayHaveAgentWork,
  waitOverNotice,
  waitSettlements,
  type LaneHandoff,
  type Ticket,
  type WaitSettlement
} from '@/shared/projectTypes'

export interface AdoptedTicket {
  ticket: Ticket
  moveHandoffs: ProjectHandoffs[]
}

const settlementsOn = (store: ProjectsStore, projectPath: string): WaitSettlement[] => {
  const hasWaitingTickets = store.state.boards?.[projectPath]?.tickets.some(isWaiting)
  return hasWaitingTickets ? waitSettlements(getBoard(store.state, projectPath)) : []
}

const settleWait = async (
  store: ProjectsStore,
  projectPath: string,
  { ticket, awaited, remaining }: Pick<WaitSettlement, 'ticket' | 'awaited' | 'remaining'>
): Promise<AdoptedTicket | null> => {
  try {
    return await store.settleTicketWait(projectPath, ticket.id, awaited, remaining)
  } catch (error) {
    store.error = `Couldn't end the wait of #${ticket.number}: ${ipcErrorMessage(error)} If it no longer waits, start it with Run.`
    return null
  }
}

interface ReleasedTicket {
  handoffs: ProjectHandoffs[]
  notice?: string
}

const releaseTicket = async (
  store: ProjectsStore,
  projectPath: string,
  settlement: WaitSettlement
): Promise<ReleasedTicket> => {
  const { awaited, finished, remaining } = settlement
  const { holdLaneId } = settlement.ticket
  const settled = await settleWait(store, projectPath, settlement)
  if (!settled) return { handoffs: [] }
  const { ticket, moveHandoffs } = settled
  const board = getBoard(store.state, projectPath)
  const isWaitOver = finished.length > 0 && remaining.length === 0
  const wasHeldInItsLane = isHeld({ ...ticket, waitsFor: awaited, holdLaneId }, board)
  if (!isWaitOver || !wasHeldInItsLane) return { handoffs: moveHandoffs }
  const toLane = boardLaneById(board, ticket.laneId)
  const starts = toLane !== undefined && fullAutoMayStart(ticket, toLane) && laneMayHaveAgentWork(toLane)
  const notice = waitOverNotice(finished, ticket.number, starts)
  const handoffs = starts ? [{ projectPath, handoffs: [{ ticket, toLane }] }] : []
  return { handoffs, notice }
}

const releaseWaitsOnce = async (store: ProjectsStore): Promise<void> => {
  const projectPaths = Object.keys(store.state.boards ?? {})
  const waits = projectPaths.flatMap((projectPath) =>
    settlementsOn(store, projectPath).map((settlement) => ({ projectPath, settlement }))
  )
  if (waits.length === 0) return
  const released: ReleasedTicket[] = []
  for (const { projectPath, settlement } of waits) released.push(await releaseTicket(store, projectPath, settlement))
  const notices = released.flatMap(({ notice }) => notice ?? [])
  if (notices.length > 0) store.notice = notices.join(' ')
  const handoffs = released.flatMap((ticket) => ticket.handoffs)
  if (handoffs.length > 0) void store.startFullAutoHandoffs(handoffs)
}

let releaseQueue: Promise<void> = Promise.resolve()

export function releaseFinishedWaits(store: ProjectsStore): Promise<void> {
  releaseQueue = releaseQueue.catch(() => undefined).then(() => releaseWaitsOnce(store))
  return releaseQueue
}

export function withoutHeldTickets(store: ProjectsStore, projectHandoffs: ProjectHandoffs[]): ProjectHandoffs[] {
  const heldTickets: Ticket[] = []
  const startable = projectHandoffs.map(({ projectPath, handoffs }) => {
    const board = getBoard(store.state, projectPath)
    const heldTicketOf = ({ ticket, toLane }: LaneHandoff) => {
      const currentTicket = board.tickets.find((candidate) => candidate.id === ticket.id) ?? ticket
      return isHeld({ ...currentTicket, laneId: toLane.id }, board) ? currentTicket : undefined
    }
    const releasedIds = new Set(
      settlementsOn(store, projectPath)
        .filter(({ remaining }) => remaining.length === 0)
        .map(({ ticket }) => ticket.id)
    )
    const unheldHandoffs = handoffs.filter((handoff) => {
      const heldTicket = heldTicketOf(handoff)
      if (heldTicket && handoff.startRequest) void store.refuseRequestedStart(projectPath, handoff, heldTicketsText([heldTicket]))
      else if (heldTicket && !releasedIds.has(heldTicket.id)) heldTickets.push(heldTicket)
      return heldTicket === undefined
    })
    return { projectPath, handoffs: unheldHandoffs }
  })
  if (heldTickets.length > 0) store.notice = `Full auto held ${heldTicketsText(heldTickets)}`
  return startable.filter(({ handoffs }) => handoffs.length > 0)
}

export async function endWaitForRun(store: ProjectsStore, projectPath: string, ticket: Ticket): Promise<boolean> {
  const heldLaneId = ticket.laneId
  if (store.autoRunning[autoRunKey(projectPath, heldLaneId)]) {
    store.notice = `This lane is still starting other agents, so #${ticket.number} didn't start and still waits. Run it again in a moment.`
    return false
  }
  const awaited = [...(ticket.waitsFor ?? [])]
  const settled = await settleWait(store, projectPath, { ticket, awaited, remaining: [] })
  if (settled?.ticket.laneId === heldLaneId) return true
  if (settled) void store.startFullAutoHandoffs(settled.moveHandoffs)
  store.notice = `#${ticket.number} just changed somewhere else, so this Run didn't start it. Check the ticket, then run it again if it still needs an agent.`
  return false
}
