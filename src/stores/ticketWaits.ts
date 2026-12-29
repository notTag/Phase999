import { ipcErrorMessage } from '@/shared/ipcError'
import type { ProjectHandoffs, ProjectsStore } from '@/stores/projects'
import {
  boardLaneById,
  getBoard,
  heldTicketsText,
  isFullAuto,
  isHeld,
  isWaiting,
  laneMayHaveAgentWork,
  waitOverNotice,
  waitSettlements,
  type LaneHandoff,
  type Ticket,
  type WaitSettlement
} from '@/shared/projectTypes'

export interface SettledWait {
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
  ticket: Ticket,
  remaining: number[]
): Promise<SettledWait | null> => {
  try {
    return await store.settleTicketWait(projectPath, ticket, remaining)
  } catch (error) {
    store.error = ipcErrorMessage(error)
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
  { ticket, finished, remaining }: WaitSettlement
): Promise<ReleasedTicket> => {
  const board = getBoard(store.state, projectPath)
  const wasHeld = isHeld(ticket, board)
  const heldLaneId = ticket.laneId
  const settled = await settleWait(store, projectPath, ticket, remaining)
  if (!settled) return { handoffs: [] }
  const hasMovedOn = settled.ticket.laneId !== heldLaneId
  if (hasMovedOn) return { handoffs: settled.moveHandoffs }
  const isWaitOver = finished.length > 0 && remaining.length === 0
  if (!wasHeld || !isWaitOver) return { handoffs: [] }
  const toLane = boardLaneById(board, heldLaneId)
  const starts = toLane !== undefined && isFullAuto(settled.ticket, toLane) && laneMayHaveAgentWork(toLane)
  const notice = waitOverNotice(finished, settled.ticket.number, starts)
  const handoffs = starts ? [{ projectPath, handoffs: [{ ticket: settled.ticket, toLane }] }] : []
  return { handoffs, notice }
}

export async function releaseFinishedWaits(store: ProjectsStore): Promise<void> {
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
  if (handoffs.length > 0) await store.startFullAutoHandoffs(handoffs)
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
      if (heldTicket && !releasedIds.has(heldTicket.id)) heldTickets.push(heldTicket)
      return heldTicket === undefined
    })
    return { projectPath, handoffs: unheldHandoffs }
  })
  if (heldTickets.length > 0) store.notice = `Full auto held ${heldTicketsText(heldTickets)}`
  return startable.filter(({ handoffs }) => handoffs.length > 0)
}

export async function endWaitForRun(store: ProjectsStore, projectPath: string, ticket: Ticket): Promise<boolean> {
  const heldLaneId = ticket.laneId
  const settled = await settleWait(store, projectPath, ticket, [])
  if (settled?.ticket.laneId === heldLaneId) return true
  if (settled) void store.startFullAutoHandoffs(settled.moveHandoffs)
  store.notice = `#${ticket.number} just changed somewhere else, so this Run didn't start it. Check the ticket, then run it again if it still needs an agent.`
  return false
}
