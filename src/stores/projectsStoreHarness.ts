import { createSeedState, CURRENT_ORCHESTRATOR_DEFAULT_PROMPT, getBoard, type Phase999State, type StartRefusal, type Ticket } from '@/shared/projectTypes'
import type { StartQueueEntry } from '@/shared/startQueue'
import { useProjectsStore } from '@/stores/projects'
import { api } from '@/stores/projectsApiMock'

// Per-entity calls echo what the store already holds, the way the repository
// returns the row as stored. Created tickets get a repo-side number.
export const REPO_TICKET_NUMBER = 42
const allTickets = () => Object.values(useProjectsStore().state.boards ?? {}).flatMap((board) => board.tickets)
const allLanes = () =>
  Object.values(useProjectsStore().state.boards ?? {}).flatMap((board) => [
    ...board.lanes,
    ...(board.unassignedLane ? [board.unassignedLane] : [])
  ])
export const mockStartQueueWithFreeSlots = (freeSlots = Infinity) => {
  api.fetchOrigin.mockResolvedValue({})
  api.leaveStartQueue.mockResolvedValue('absent')
  api.reportStart.mockResolvedValue(undefined)
  api.joinStartQueue.mockImplementation(async (entries: StartQueueEntry[]) => {
    const joined = entries.map(({ ticketId, laneId }) => ({ ticketId, laneId }))
    const starting = joined.slice(0, freeSlots)
    for (const ticket of starting) useProjectsStore().handleStartQueueEvent({ kind: 'turn', ...ticket })
    return { joined, startingCount: starting.length }
  })
}

export const mockEntityWrites = () => {
  mockStartQueueWithFreeSlots()
  api.refreshProjectState.mockResolvedValue(null)
  api.createTicket.mockImplementation(async (_path: string, ticket: Ticket) => ({ ...ticket, number: REPO_TICKET_NUMBER }))
  api.updateTicket.mockImplementation(async (id: string, patch: Partial<Ticket>) => ({
    ...allTickets().find((ticket) => ticket.id === id),
    ...patch
  }))
  api.settleTicketWait.mockImplementation(async (id: string, awaited: number[], remaining: number[]) => {
    const ticket = allTickets().find((candidate) => candidate.id === id)
    if (!ticket || JSON.stringify(ticket.waitsFor ?? []) !== JSON.stringify(awaited)) return null
    const clearedWait = { waitsFor: undefined, holdLaneId: undefined }
    return { ...ticket, ...(remaining.length > 0 ? { waitsFor: remaining } : clearedWait) }
  })
  api.claimStartRequest.mockImplementation(async (id: string, requestId: string) => {
    const ticket = allTickets().find((candidate) => candidate.id === id)
    return ticket?.startRequest?.id === requestId ? { ...ticket, startRequest: undefined, startRefusal: undefined } : null
  })
  api.saveStartRefusal.mockImplementation(async (id: string, startRefusal: StartRefusal) => {
    const ticket = allTickets().find((candidate) => candidate.id === id)
    return !ticket || ticket.startRequest ? null : { ...ticket, startRefusal }
  })
  api.createLane.mockImplementation(async (_path: string, lane: unknown) => lane)
  api.updateLane.mockImplementation(async (_path: string, laneId: string, patch: object) => ({
    ...allLanes().find((lane) => lane.id === laneId),
    ...patch
  }))
  api.reorderLanes.mockResolvedValue(undefined)
  api.deleteLane.mockResolvedValue(undefined)
  api.deleteTicket.mockResolvedValue(undefined)
  api.updateProject.mockImplementation(async (path: string, patch: object) => ({
    ...useProjectsStore().state.snapshot.projects.find((project) => project.path === path),
    ...patch
  }))
}

export const PROJECT_PATH = '/code/app'

export const stateWithTicketIn = (laneId: string): Phase999State => {
  const ticket: Ticket = {
    id: 'ticket-1',
    number: 7,
    laneId,
    title: 'Add the thing',
    description: '',
    createdAt: '2026-01-01T00:00:00.000Z',
    fullAuto: true
  }
  return {
    ...createSeedState(),
    defaultAgentOrchestratorPrompt: CURRENT_ORCHESTRATOR_DEFAULT_PROMPT,
    boards: {
      [PROJECT_PATH]: {
        lanes: [
          { id: 'idea', name: 'Idea', agentPrompt: '', agentFilePath: '', fullAuto: true },
          { id: 'prd', name: 'PRD', agentPrompt: 'Write a PRD.', agentFilePath: '', fullAuto: true },
          { id: 'dev', name: 'In Development', agentPrompt: 'Build it.', agentFilePath: '', autoRunTerminalId: 'iterm2', fullAuto: true }
        ],
        tickets: [ticket]
      }
    }
  }
}

export const hideLane = (state: Phase999State, laneId: string): Phase999State => {
  const board = getBoard(state, PROJECT_PATH)
  const hiddenWorkflow = { id: 'default', name: 'Development', lanes: board.lanes.map(({ id, name }) => ({ id, name })) }
  const lanes = board.lanes.filter((lane) => lane.id !== laneId)
  const activeWorkflow = { id: 'other', name: 'Other', lanes: lanes.map(({ id, name }) => ({ id, name })) }
  const workflows = [hiddenWorkflow, activeWorkflow]
  return { ...state, boards: { [PROJECT_PATH]: { ...board, lanes, workflows, activeWorkflowId: 'other' } } }
}

export const flushLaunches = () => new Promise((resolve) => setTimeout(resolve, 0))

export const openedInProject = async (_path: string, _targetId: string, launches: unknown[]) => ({
  runDirectories: launches.map(() => PROJECT_PATH)
})

export const ticketLaunches = () => api.autoRunLane.mock.calls.filter(([, , launches]) => launches.length > 0)

export const orchestratorLaunches = () => api.autoRunLane.mock.calls.filter(([, , , , orchestrator]) => orchestrator !== undefined)
