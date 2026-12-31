import { formatClockTime } from '@/components/board/boardFormat'
import { autoRunKey, isFailedLaunch, LAUNCH_RETRY_DELAYS_MS, launchKey } from '@/shared/launchProblem'
import { TERMINAL_TARGETS } from '@/shared/openInTargets'
import { boardLaneById, fullAutoMayStart, getBoard, isFullAuto, isScriptRun, type LaneHandoff, type SwimLane, type Ticket, type TicketAgentRun } from '@/shared/projectTypes'
import { tabLiveness, type LaunchFailure } from '@/stores/agentRuns'
import type { ProjectsStore } from '@/stores/projects'
import { fullAutoFailureHeadline, pendingRetriesText, retryInstruction, withFailedStart } from '@/stores/startFailures'

export const ALL_RETRIES_USED = LAUNCH_RETRY_DELAYS_MS.length
const POSTPONED_RETRY_DELAY_MS = 60_000

const currentTicket = (store: ProjectsStore, projectPath: string, ticketId: string) =>
  getBoard(store.state, projectPath).tickets.find((ticket) => ticket.id === ticketId)

const failedRunStartedAtIn = (ticket: Ticket | undefined, lane: SwimLane): string | undefined => {
  const run = ticket?.agentRun
  const isFailedInLane = ticket?.laneId === lane.id && run?.laneId === lane.id && isFailedLaunch(run)
  return isFailedInLane && fullAutoMayStart(ticket, lane) && !lane.closesTicket ? run.startedAt : undefined
}

interface FailedRun {
  ticketId: string
  startedAt: string
}

const scheduleRetry = (
  store: ProjectsStore,
  projectPath: string,
  laneId: string,
  failedRuns: FailedRun[],
  retryNumber: number,
  delayMs: number
): number => {
  const retryAt = Date.now() + delayMs
  if (failedRuns.length === 0) return retryAt
  for (const { ticketId, startedAt } of failedRuns) {
    store.launchRetries[ticketId] = { retryNumber, retryAt, failedRunStartedAt: startedAt }
  }
  setTimeout(() => void retryFailedLaunch(store, projectPath, laneId, failedRuns, retryNumber), delayMs)
  return retryAt
}

const noteFailedRequest = (store: ProjectsStore, projectPath: string, handoff: LaneHandoff, failure: LaunchFailure) => {
  store.noteFailedStart(projectPath, handoff.toLane.id, handoff.ticket, failure)
  void store.refuseRequestedStart(projectPath, handoff, failure.reason)
}

export function noteFailedHandoffs(
  store: ProjectsStore,
  projectPath: string,
  handoffs: LaneHandoff[],
  failure: LaunchFailure
): void {
  const { reason, canPass } = failure
  const [{ toLane: launchedLane, retriesUsed = 0, startRequest }] = handoffs
  if (startRequest) {
    const isRunningHere = ({ ticket }: LaneHandoff) => {
      const run = currentTicket(store, projectPath, ticket.id)?.agentRun
      return run?.status === 'running' && run.laneId === launchedLane.id
    }
    const failedHandoffs = handoffs.filter((handoff) => !isRunningHere(handoff))
    for (const handoff of failedHandoffs) noteFailedRequest(store, projectPath, handoff, failure)
    return
  }
  const toLane = boardLaneById(getBoard(store.state, projectPath), launchedLane.id) ?? launchedLane
  const retryable = handoffs.flatMap(({ ticket }) => {
    const startedAt = failedRunStartedAtIn(currentTicket(store, projectPath, ticket.id), toLane)
    return startedAt ? [{ ticketId: ticket.id, number: ticket.number, startedAt }] : []
  })
  const failedTickets = retryable.length > 0 ? retryable : handoffs.map(({ ticket }) => ticket)
  const headline = fullAutoFailureHeadline(failedTickets, toLane.name)
  const retryDelayMs = LAUNCH_RETRY_DELAYS_MS[retriesUsed]
  const willRetry = canPass && retryDelayMs !== undefined && retryable.length > 0
  if (!willRetry) {
    store.notice = null
    store.error = `${headline}${retryInstruction(retryable.length)}\n${reason}`
    return
  }
  const retryAt = scheduleRetry(store, projectPath, toLane.id, retryable, retriesUsed + 1, retryDelayMs)
  store.notice = `${headline} Next try at ${formatClockTime(retryAt)}.\n${reason}`
}

export function noteFailedStart(
  store: ProjectsStore,
  projectPath: string,
  laneId: string,
  { id: ticketId, number }: Ticket,
  { reason }: LaunchFailure
): void {
  const laneName = boardLaneById(getBoard(store.state, projectPath), laneId)?.name ?? laneId
  const starter = isScriptRun(currentTicket(store, projectPath, ticketId)?.agentRun) ? 'script' : 'agent'
  const lane = { laneKey: autoRunKey(projectPath, laneId), laneName, starter } as const
  store.startFailures = withFailedStart(store.startFailures, lane, { ticketId, number, reason, hasRetryButton: false })
}

export function noteFailedQueuedHandoff(
  store: ProjectsStore,
  projectPath: string,
  handoff: LaneHandoff,
  failure: LaunchFailure
): void {
  if (handoff.startRequest) {
    noteFailedRequest(store, projectPath, handoff, failure)
    return
  }
  const { ticket: { id: ticketId, number }, toLane: launchedLane, retriesUsed = 0 } = handoff
  const { reason, canPass } = failure
  const toLane = boardLaneById(getBoard(store.state, projectPath), launchedLane.id) ?? launchedLane
  const laneKey = autoRunKey(projectPath, toLane.id)
  const startedAt = failedRunStartedAtIn(currentTicket(store, projectPath, ticketId), toLane)
  const retryDelayMs = LAUNCH_RETRY_DELAYS_MS[retriesUsed]
  if (!canPass || retryDelayMs === undefined || !startedAt) {
    const lane = { laneKey, laneName: toLane.name, starter: 'full-auto' } as const
    const failedStart = { ticketId, number, reason, hasRetryButton: startedAt !== undefined }
    store.startFailures = withFailedStart(store.startFailures, lane, failedStart)
    return
  }
  scheduleRetry(store, projectPath, toLane.id, [{ ticketId, startedAt }], retriesUsed + 1, retryDelayMs)
  store.launchRetries[ticketId].failedStart = { laneKey, laneName: toLane.name, number, reason }
  store.notice = pendingRetriesText(store.launchRetries)
}

const isWaitingInHiddenLane = (store: ProjectsStore, projectPath: string, laneId: string, { ticketId, startedAt }: FailedRun) => {
  const ticket = currentTicket(store, projectPath, ticketId)
  return Boolean(ticket?.fullAuto) && ticket?.laneId === laneId && ticket.agentRun?.startedAt === startedAt
}

const retryFailedLaunch = async (
  store: ProjectsStore,
  projectPath: string,
  laneId: string,
  failedRuns: FailedRun[],
  retryNumber: number
): Promise<void> => {
  const isRefreshed = await store.refresh()
  const dueRuns = failedRuns.filter(({ ticketId, startedAt }) => store.launchRetries[ticketId]?.failedRunStartedAt === startedAt)
  if (dueRuns.length === 0) return
  if (!isRefreshed) {
    scheduleRetry(store, projectPath, laneId, dueRuns, retryNumber, POSTPONED_RETRY_DELAY_MS)
    return
  }
  for (const { ticketId } of dueRuns) delete store.launchRetries[ticketId]
  const toLane = boardLaneById(getBoard(store.state, projectPath), laneId)
  if (!toLane) {
    const waitingRuns = dueRuns.filter((failedRun) => isWaitingInHiddenLane(store, projectPath, laneId, failedRun))
    scheduleRetry(store, projectPath, laneId, waitingRuns, retryNumber, POSTPONED_RETRY_DELAY_MS)
    return
  }
  const handoffs = dueRuns.flatMap(({ ticketId, startedAt }) => {
    const ticket = currentTicket(store, projectPath, ticketId)
    const isSameFailedRun = failedRunStartedAtIn(ticket, toLane) === startedAt
    const startKey = launchKey(ticketId, laneId)
    const canRetry = ticket && isSameFailedRun && !store.launching[startKey] && !store.waitingToStart[startKey]
    return canRetry ? [{ ticket, toLane, retriesUsed: retryNumber }] : []
  })
  if (handoffs.length > 0) await store.startFullAutoHandoffs([{ projectPath, handoffs }])
}

export const terminalHoldingTab = async ({ terminalId, tabTitle }: TicketAgentRun): Promise<string | undefined> => {
  if (!terminalId) return undefined
  const liveness = await tabLiveness(terminalId, tabTitle)
  if (liveness !== 'alive') return undefined
  const terminal = TERMINAL_TARGETS.find(({ id }) => id === terminalId)
  return terminal?.label ?? terminalId
}

const hasSameRun = (before: Ticket, after: Ticket) =>
  before.agentRun?.startedAt === after.agentRun?.startedAt && before.agentRun?.status === after.agentRun?.status

const requestedHandoff = async (
  store: ProjectsStore,
  projectPath: string,
  shownTicket: Ticket
): Promise<LaneHandoff | undefined> => {
  const isRefreshed = await store.refresh()
  const ticket = currentTicket(store, projectPath, shownTicket.id)
  if (!isRefreshed || !ticket || ticket.laneId !== shownTicket.laneId || !hasSameRun(shownTicket, ticket)) return undefined
  const toLane = boardLaneById(getBoard(store.state, projectPath), ticket.laneId)
  if (!toLane || toLane.closesTicket || !isFullAuto(ticket, toLane)) return undefined
  const openTerminal = isFailedLaunch(ticket.agentRun) ? await terminalHoldingTab(ticket.agentRun) : undefined
  if (openTerminal) {
    store.notice = `Didn't start #${ticket.number}: its agent tab is already open in ${openTerminal}.`
    return undefined
  }
  return { ticket, toLane, retriesUsed: ALL_RETRIES_USED }
}

export async function startLaneAgent(store: ProjectsStore, projectPath: string, ticketId: string): Promise<void> {
  const ticket = currentTicket(store, projectPath, ticketId)
  if (!ticket) return
  const shownTicket = { ...ticket }
  const requestKey = launchKey(ticketId, shownTicket.laneId)
  if (store.launching[requestKey] || store.waitingToStart[requestKey]) return
  store.launching[requestKey] = true
  store.error = null
  delete store.launchRetries[ticketId]
  const handoff = await requestedHandoff(store, projectPath, shownTicket)
  if (handoff) await store.startFullAutoHandoffs([{ projectPath, handoffs: [handoff] }])
  else delete store.launching[requestKey]
}
