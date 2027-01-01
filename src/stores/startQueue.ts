import { watch } from 'vue'

import { phase999Api } from '@/services/phase999Api'
import { launchKey } from '@/shared/launchProblem'
import {
  agentRunningReason,
  boardLaneById,
  heldTicketsText,
  isFullAuto,
  isHeld,
  LANE_NOT_IN_WORKFLOW_REASON,
  laneStartRefusal,
  newerRunReason,
  skippedRunsNotice,
  splitRunnable,
  takenOutOfQueueReason,
  type Ticket,
  type TicketAgentRun
} from '@/shared/projectTypes'
import type { QueuedTicket, StartQueueEntry, StartQueueEvent, StartReport } from '@/shared/startQueue'
import type { LaunchFailure } from '@/stores/agentRuns'
import type { ProjectsStore } from '@/stores/projects'

export interface WaitingTicket extends QueuedTicket {
  projectPath: string
}

export interface QueuedStart extends WaitingTicket {
  entry: StartQueueEntry
  lastRunStartedAt: string | undefined
  restoredAt: string | undefined
  needsFullAuto: boolean
  onDropped?: (reason: string) => void
  start: (ticket: Ticket, onLaunched: () => void, onRunEnded: () => void) => Promise<boolean>
}

export interface HeadlessTurn {
  prepareDirectory?: (run: TicketAgentRun) => Promise<string>
  onSent: () => void
  onNeverStarted: (failure: LaunchFailure) => void
}

export const hasLostConnection = (error: unknown): boolean => error instanceof TypeError

export const killSettled = async (store: ProjectsStore, ticketId: string): Promise<void> => {
  if (!store.agentKilling[ticketId]) return
  await new Promise<void>((resolve) => {
    watch(() => store.agentKilling[ticketId], () => resolve(), { once: true })
  })
}

export interface JoinedStarts {
  joinedIds: Set<string>
  startingCount: number
}

const queuedStarts = new Map<string, QueuedStart>()
const turnsUnderWay = new Map<string, QueuedStart>()

const keyOf = ({ ticketId, laneId }: QueuedTicket) => launchKey(ticketId, laneId)

const queuedTicketOf = ({ id, laneId }: Ticket): QueuedTicket => ({ ticketId: id, laneId })

export const isWaitingToStart = (store: ProjectsStore, ticket: Ticket): boolean =>
  Boolean(store.waitingToStart[keyOf(queuedTicketOf(ticket))])

export const alreadyWaitingNotice = (tickets: Ticket[], laneName: string): string | null => {
  if (tickets.length === 0) return null
  const ticketNumbers = tickets.map(({ number }) => `#${number}`).join(', ')
  return `Skipped ${ticketNumbers}: already waiting to start in ${laneName}`
}

const forget = (store: ProjectsStore, ticket: QueuedTicket) => {
  queuedStarts.delete(keyOf(ticket))
  delete store.waitingToStart[keyOf(ticket)]
}

const isScriptStart = ({ entry }: QueuedStart): boolean => Boolean(entry.scriptTabTitle ?? entry.scriptRunId)

const refuseUnrequestedStart = (store: ProjectsStore, { projectPath, laneId }: QueuedStart, ticket: Ticket, reason: string) => {
  const startRequest = { id: crypto.randomUUID(), laneId }
  void store.refuseRequestedStart(projectPath, { ticket, startRequest }, reason)
}

const forgetTakenOut = (store: ProjectsStore, ticket: QueuedTicket) => {
  const queued = queuedStarts.get(keyOf(ticket))
  forget(store, ticket)
  const waitingTicket = queued && ticketOnBoard(store, queued)
  if (!waitingTicket) return
  const reason = takenOutOfQueueReason(waitingTicket.number)
  if (queued.onDropped) queued.onDropped(reason)
  else if (!isScriptStart(queued)) refuseUnrequestedStart(store, queued, waitingTicket, reason)
}

const reportStart = ({ ticketId, laneId }: QueuedTicket, outcome: StartReport) =>
  phase999Api.reportStart({ ticketId, laneId }, outcome).catch(() => undefined)

export async function joinStartQueue(store: ProjectsStore, starts: QueuedStart[]): Promise<JoinedStarts> {
  const newStarts = starts.filter((start) => !store.waitingToStart[keyOf(start)])
  if (newStarts.length === 0) return { joinedIds: new Set(), startingCount: 0 }
  for (const start of newStarts) {
    const { projectPath, ticketId, laneId } = start
    queuedStarts.set(keyOf(start), start)
    store.waitingToStart[keyOf(start)] = { projectPath, ticketId, laneId }
  }
  try {
    const { joined, startingCount } = await phase999Api.joinStartQueue(newStarts.map(({ entry }) => entry))
    const joinedIds = new Set(joined.map(({ ticketId }) => ticketId))
    for (const start of newStarts) if (!joinedIds.has(start.ticketId)) forget(store, start)
    return { joinedIds, startingCount }
  } catch (error) {
    for (const start of newStarts) forget(store, start)
    throw error
  }
}

export async function rejoinStartQueue(store: ProjectsStore): Promise<void> {
  const entries = Object.keys(store.waitingToStart).flatMap((key) => queuedStarts.get(key)?.entry ?? [])
  if (entries.length > 0) await phase999Api.joinStartQueue(entries).catch(() => undefined)
}

const ticketOnBoard = (store: ProjectsStore, { projectPath, ticketId, laneId }: WaitingTicket): Ticket | undefined =>
  store.board(projectPath).tickets.find((ticket) => ticket.id === ticketId && ticket.laneId === laneId)

const wasRestoredWhileQueued = (store: ProjectsStore, queued: QueuedStart): boolean =>
  ticketOnBoard(store, queued)?.restoredAt !== queued.restoredAt

const startableTicket = (store: ProjectsStore, queued: QueuedStart): Ticket | undefined => {
  const board = store.board(queued.projectPath)
  const lane = boardLaneById(board, queued.laneId)
  const ticket = ticketOnBoard(store, queued)
  if (!lane || !ticket || store.agentRunning[ticket.id] || wasRestoredWhileQueued(store, queued)) return undefined
  const hasNewerRun = ticket.agentRun?.startedAt !== queued.lastRunStartedAt
  const hasLostFullAuto = queued.needsFullAuto && (lane.closesTicket || !isFullAuto(ticket, lane))
  const hasLostAgentWork = queued.onDropped !== undefined && laneStartRefusal(lane, true) !== undefined
  return hasNewerRun || hasLostFullAuto || hasLostAgentWork || isHeld(ticket, board) ? undefined : ticket
}

const dropReason = (store: ProjectsStore, queued: QueuedStart): string => {
  const board = store.board(queued.projectPath)
  const lane = boardLaneById(board, queued.laneId)
  const ticket = ticketOnBoard(store, queued)
  if (!lane || !ticket) return LANE_NOT_IN_WORKFLOW_REASON
  const isRunning = store.agentRunning[ticket.id] || splitRunnable([ticket], lane.id).skipped.length > 0
  if (isRunning) return agentRunningReason(ticket.number, lane.name)
  if (isHeld(ticket, board)) return heldTicketsText([ticket])
  return laneStartRefusal(lane, true) ?? newerRunReason(ticket.number, lane.name)
}

const reportRunEnd = (queued: QueuedStart) => {
  const key = keyOf(queued)
  const latestStart = queuedStarts.get(key) ?? turnsUnderWay.get(key) ?? queued
  if (latestStart === queued) void reportStart(queued, 'ended')
}

const takeTurn = async (store: ProjectsStore, queued: QueuedStart): Promise<StartReport | undefined> => {
  const key = keyOf(queued)
  const isRefreshed = await store.refresh()
  if (queuedStarts.get(key) !== queued) return 'ended'
  if (!isRefreshed) return 'postponed'
  const ticket = startableTicket(store, queued)
  forget(store, queued)
  if (!ticket) {
    if (!wasRestoredWhileQueued(store, queued)) queued.onDropped?.(dropReason(store, queued))
    return 'ended'
  }
  store.launching[key] = true
  try {
    const reportLaunched = () => void reportStart(queued, 'launched')
    const hasStarted = await queued.start(ticket, reportLaunched, () => reportRunEnd(queued))
    return hasStarted ? undefined : 'ended'
  } finally {
    delete store.launching[key]
  }
}

const answerTurn = async (store: ProjectsStore, ticket: QueuedTicket): Promise<void> => {
  const key = keyOf(ticket)
  if (turnsUnderWay.has(key)) return
  const queued = queuedStarts.get(key)
  if (!queued) return void reportStart(ticket, 'ended')
  turnsUnderWay.set(key, queued)
  const outcome = await takeTurn(store, queued).catch((): StartReport => 'ended')
  turnsUnderWay.delete(key)
  if (outcome) await reportStart(ticket, outcome)
}

export function handleStartQueueEvent(store: ProjectsStore, { kind, ...ticket }: StartQueueEvent): void {
  if (kind === 'removed') forgetTakenOut(store, ticket)
  else if (kind === 'run-by-hand') forget(store, ticket)
  else void answerTurn(store, ticket)
}

export const departedWaitingTickets = (store: ProjectsStore): WaitingTicket[] =>
  Object.values(store.waitingToStart).filter((waiting) => !ticketOnBoard(store, waiting))

export async function dropDepartedStarts(store: ProjectsStore): Promise<void> {
  const departed = departedWaitingTickets(store)
  for (const waiting of departed) forget(store, waiting)
  await Promise.all(departed.map(({ ticketId, laneId }) => phase999Api.leaveStartQueue({ ticketId, laneId })))
}

const hasLeftQueue = async (store: ProjectsStore, ticket: Ticket, isRunByHand: boolean): Promise<boolean> => {
  const leave = await phase999Api.leaveStartQueue({ ...queuedTicketOf(ticket), isRunByHand })
  if (leave === 'starting') store.notice = `#${ticket.number} is already starting.`
  return leave !== 'starting'
}

export async function leaveStartQueue(store: ProjectsStore, ticket: Ticket): Promise<boolean> {
  const hasLeft = await hasLeftQueue(store, ticket, false)
  if (hasLeft) forgetTakenOut(store, queuedTicketOf(ticket))
  return hasLeft
}

export async function leaveStartQueueToRun(store: ProjectsStore, projectPath: string, ticket: Ticket): Promise<boolean> {
  const hasLeft = await hasLeftQueue(store, ticket, true)
  if (!hasLeft) return false
  forget(store, queuedTicketOf(ticket))
  await store.refresh()
  const board = store.board(projectPath)
  const currentTicket = board.tickets.find(({ id }) => id === ticket.id) ?? ticket
  const { skipped } = splitRunnable([currentTicket], ticket.laneId)
  const laneName = boardLaneById(board, ticket.laneId)?.name ?? ticket.laneId
  if (skipped.length > 0) store.notice = skippedRunsNotice(skipped, laneName)
  return skipped.length === 0
}
