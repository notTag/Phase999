import { formatClockTime } from '@/components/board/boardFormat'
import { isFailedLaunch, LAUNCH_RETRY_DELAYS_MS, launchKey } from '@/shared/launchProblem'
import { TERMINAL_TARGETS } from '@/shared/openInTargets'
import { boardLaneById, getBoard, isFullAuto, type LaneHandoff, type SwimLane, type Ticket } from '@/shared/projectTypes'
import { tabLiveness, type LaunchFailure } from '@/stores/agentRuns'
import type { ProjectsStore } from '@/stores/projects'

const ALL_RETRIES_USED = LAUNCH_RETRY_DELAYS_MS.length
const POSTPONED_RETRY_DELAY_MS = 60_000

const currentTicket = (store: ProjectsStore, projectPath: string, ticketId: string) =>
  getBoard(store.state, projectPath).tickets.find((ticket) => ticket.id === ticketId)

const failedRunStartedAtIn = (ticket: Ticket | undefined, lane: SwimLane): string | undefined => {
  const run = ticket?.agentRun
  const isFailedInLane = ticket?.laneId === lane.id && run?.laneId === lane.id && isFailedLaunch(run)
  return isFailedInLane && isFullAuto(ticket, lane) && !lane.closesTicket ? run.startedAt : undefined
}

interface FailedRun {
  ticketId: string
  startedAt: string
}

const retryInstruction = (retryableCount: number) => {
  if (retryableCount === 0) return ''
  return ` Press Retry on ${retryableCount === 1 ? 'the ticket' : 'each ticket'} to try again.`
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

export function noteFailedHandoffs(
  store: ProjectsStore,
  projectPath: string,
  handoffs: LaneHandoff[],
  { reason, canPass }: LaunchFailure
): void {
  const [{ toLane: launchedLane, retriesUsed = 0 }] = handoffs
  const toLane = boardLaneById(getBoard(store.state, projectPath), launchedLane.id) ?? launchedLane
  const retryable = handoffs.flatMap(({ ticket }) => {
    const startedAt = failedRunStartedAtIn(currentTicket(store, projectPath, ticket.id), toLane)
    return startedAt ? [{ ticketId: ticket.id, number: ticket.number, startedAt }] : []
  })
  const failedNumbers = retryable.length > 0 ? retryable.map(({ number }) => number) : handoffs.map(({ ticket }) => ticket.number)
  const ticketNumbers = failedNumbers.map((number) => `#${number}`).join(', ')
  const headline = `Full auto couldn't start ${ticketNumbers} in ${toLane.name}.`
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
    const canRetry = ticket && isSameFailedRun && !store.launching[launchKey(ticketId, laneId)]
    return canRetry ? [{ ticket, toLane, retriesUsed: retryNumber }] : []
  })
  if (handoffs.length > 0) await store.startFullAutoHandoffs([{ projectPath, handoffs }])
}

const terminalHoldingFailedTab = async ({ agentRun }: Ticket): Promise<string | undefined> => {
  if (!isFailedLaunch(agentRun) || !agentRun.terminalId) return undefined
  const liveness = await tabLiveness(agentRun.terminalId, agentRun.tabTitle)
  if (liveness !== 'alive') return undefined
  const terminal = TERMINAL_TARGETS.find(({ id }) => id === agentRun.terminalId)
  return terminal?.label ?? agentRun.terminalId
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
  const openTerminal = await terminalHoldingFailedTab(ticket)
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
  if (store.launching[requestKey]) return
  store.launching[requestKey] = true
  store.error = null
  delete store.launchRetries[ticketId]
  const handoff = await requestedHandoff(store, projectPath, shownTicket)
  if (handoff) await store.startFullAutoHandoffs([{ projectPath, handoffs: [handoff] }])
  else delete store.launching[requestKey]
}
