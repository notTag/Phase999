import { computed, watch } from 'vue'
import { launchKey, launchProblemIn, type LaunchProblem, type PendingLaunchRetry } from '@/shared/launchProblem'
import { boardLaneById, boardLanesWithUnassigned, isHeld, type Ticket } from '@/shared/projectTypes'
import { useBoardContext } from './boardContext'
import { isWaitingToStart } from '@/stores/startQueue'
import { useLaneClock } from './laneClock'

export interface TicketLaunchProblem {
  problem: LaunchProblem
  reason?: string
  retry?: PendingLaunchRetry
}

export const useAgentFileLanes = () => {
  const { store, projectPath, board } = useBoardContext()
  const laneClock = useLaneClock()
  const laneFiles = computed(() =>
    JSON.stringify(boardLanesWithUnassigned(board.value).map(({ name, agentPrompt, agentFilePath }) => [name, agentPrompt, agentFilePath]))
  )
  watch(
    [projectPath, () => store.loaded, laneFiles, laneClock],
    ([path, loaded]) => {
      if (loaded) void store.refreshAgentFileLanes(path)
    },
    { immediate: true }
  )
}

export const useLaunchProblems = () => {
  const { store, projectPath, board } = useBoardContext()
  const laneClock = useLaneClock()
  const agentFileLaneIds = computed(() => new Set(store.agentFileLaneIds[projectPath.value] ?? []))

  const isLaunching = ({ id, laneId }: Ticket) => Boolean(store.launching[launchKey(id, laneId)])

  const launchProblemOf = (ticket: Ticket): TicketLaunchProblem | undefined => {
    if (isWaitingToStart(store, ticket)) return { problem: 'waiting-to-start' }
    if (isLaunching(ticket) || store.agentRunning[ticket.id] || isHeld(ticket, board.value)) return undefined
    const lane = boardLaneById(board.value, ticket.laneId)
    const problem = launchProblemIn(ticket, lane, agentFileLaneIds.value.has(ticket.laneId), laneClock.value)
    if (problem !== 'launch-failed') return problem && { problem }
    const pendingRetry = store.launchRetries[ticket.id]
    const retriesThisRun = pendingRetry?.failedRunStartedAt === ticket.agentRun?.startedAt
    return { problem, reason: ticket.agentRun?.output, retry: retriesThisRun ? pendingRetry : undefined }
  }

  const startLaneAgent = (ticketId: string) => void store.startLaneAgent(projectPath.value, ticketId)

  const leaveStartQueue = (ticket: Ticket) => void store.leaveStartQueue(ticket)

  return { isLaunching, launchProblemOf, startLaneAgent, leaveStartQueue }
}
