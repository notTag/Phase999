import { formatClockTime } from '@/components/board/boardFormat'
import { isFailedLaunch, LAUNCH_RETRY_DELAYS_MS } from '@/shared/launchProblem'
import { TERMINAL_TARGETS } from '@/shared/openInTargets'
import { boardLaneById, getBoard, isFullAuto, type LaneHandoff, type Ticket } from '@/shared/projectTypes'
import { tabLiveness, type LaunchFailure } from '@/stores/agentRuns'
import type { ProjectsStore } from '@/stores/projects'

const ALL_RETRIES_USED = LAUNCH_RETRY_DELAYS_MS.length

const currentTicket = (store: ProjectsStore, projectPath: string, ticketId: string) =>
  getBoard(store.state, projectPath).tickets.find((ticket) => ticket.id === ticketId)

const failedRunStartedAtIn = (ticket: Ticket | undefined, laneId: string): string | undefined => {
  const run = ticket?.agentRun
  const isFailedInLane = ticket?.laneId === laneId && run?.laneId === laneId && isFailedLaunch(run)
  return isFailedInLane && isFullAuto(ticket) ? run.startedAt : undefined
}

export function noteFailedHandoffs(
  store: ProjectsStore,
  projectPath: string,
  handoffs: LaneHandoff[],
  { reason, canPass }: LaunchFailure
): void {
  const [{ toLane, retriesUsed = 0 }] = handoffs
  const ticketNumbers = handoffs.map(({ ticket }) => `#${ticket.number}`).join(', ')
  const headline = `Full auto couldn't start ${ticketNumbers} in ${toLane.name}.`
  const retryDelayMs = LAUNCH_RETRY_DELAYS_MS[retriesUsed]
  const failedRuns = handoffs.flatMap(({ ticket }) => {
    const startedAt = failedRunStartedAtIn(currentTicket(store, projectPath, ticket.id), toLane.id)
    return startedAt ? [{ ticketId: ticket.id, startedAt }] : []
  })
  const willRetry = canPass && retryDelayMs !== undefined && failedRuns.length > 0
  if (!willRetry) {
    const retryTarget = handoffs.length === 1 ? 'the ticket' : 'each ticket'
    store.notice = null
    store.error = `${headline} Press Retry on ${retryTarget} to try again.\n${reason}`
    return
  }
  const retryNumber = retriesUsed + 1
  const retryAt = Date.now() + retryDelayMs
  for (const { ticketId, startedAt } of failedRuns) {
    store.launchRetries[ticketId] = { retryNumber, retryAt, failedRunStartedAt: startedAt }
  }
  store.notice = `${headline} Next try at ${formatClockTime(retryAt)}.\n${reason}`
  setTimeout(() => void retryFailedLaunch(store, projectPath, toLane.id, failedRuns, retryNumber), retryDelayMs)
}

const retryFailedLaunch = async (
  store: ProjectsStore,
  projectPath: string,
  laneId: string,
  failedRuns: { ticketId: string; startedAt: string }[],
  retryNumber: number
): Promise<void> => {
  await store.refresh()
  const dueRuns = failedRuns.filter(({ ticketId, startedAt }) => {
    const isStillPending = store.launchRetries[ticketId]?.failedRunStartedAt === startedAt
    if (isStillPending) delete store.launchRetries[ticketId]
    return isStillPending
  })
  const toLane = boardLaneById(getBoard(store.state, projectPath), laneId)
  if (!toLane || toLane.closesTicket) return
  const handoffs = dueRuns.flatMap(({ ticketId, startedAt }) => {
    const ticket = currentTicket(store, projectPath, ticketId)
    const isSameFailedRun = failedRunStartedAtIn(ticket, laneId) === startedAt
    const canRetry = ticket && isSameFailedRun && !store.launching[ticketId]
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

const requestedHandoff = async (
  store: ProjectsStore,
  projectPath: string,
  ticketId: string
): Promise<LaneHandoff | undefined> => {
  const laneIdAtRequest = currentTicket(store, projectPath, ticketId)?.laneId
  await store.refresh()
  const ticket = currentTicket(store, projectPath, ticketId)
  if (!ticket || ticket.laneId !== laneIdAtRequest) return undefined
  const toLane = boardLaneById(getBoard(store.state, projectPath), ticket.laneId)
  if (!toLane) return undefined
  const openTerminal = await terminalHoldingFailedTab(ticket)
  if (openTerminal) {
    store.notice = `Didn't start #${ticket.number}: its agent tab is already open in ${openTerminal}.`
    return undefined
  }
  return { ticket, toLane, retriesUsed: ALL_RETRIES_USED }
}

export async function startLaneAgent(store: ProjectsStore, projectPath: string, ticketId: string): Promise<void> {
  if (store.launching[ticketId]) return
  store.launching[ticketId] = true
  store.error = null
  delete store.launchRetries[ticketId]
  const handoff = await requestedHandoff(store, projectPath, ticketId)
  if (handoff) await store.startFullAutoHandoffs([{ projectPath, handoffs: [handoff] }])
  else delete store.launching[ticketId]
}
