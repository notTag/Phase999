import {
  changedFields,
  orderedIds,
  sameRow,
  UNASSIGNED_LANE_ID,
  withoutStoreOwnedFields,
  type Phase999State,
  type ProjectBoard,
  type ProjectRecord,
  type SwimLane,
  type Ticket
} from '../../src/shared/projectTypes.js'
import {
  SETTING_BOARD_PREFERENCES,
  SETTING_DEFAULT_AGENT_ORCHESTRATOR_PROMPT,
  SETTING_ONBOARDING_SKIPPED,
  SETTING_SCAN_FAILURES,
  SETTING_SCANNED_AT,
  SETTING_THEME,
  SETTING_UPDATED_AT,
  SETTING_VERSION
} from './schema.js'

const AHEAD_OF_ORDERED_LANES = -1

export type PositionedLane = { lane: SwimLane; position: number }

export const keyBy = <T>(items: T[], keyOf: (item: T) => string) => new Map(items.map((item) => [keyOf(item), item]))

export const positionedLanes = (board: ProjectBoard): PositionedLane[] => {
  const normalizeLane = (lane: SwimLane): SwimLane => ({
    ...lane,
    orchestratorPrompt: lane.orchestratorPrompt ?? '',
    orchestratorFilePath: lane.orchestratorFilePath ?? '',
    currentAgentOrchestratorPrompt: lane.currentAgentOrchestratorPrompt ?? ''
  })
  const unassigned = board.unassignedLane
    ? [{ lane: normalizeLane({ ...board.unassignedLane, id: UNASSIGNED_LANE_ID }), position: AHEAD_OF_ORDERED_LANES }]
    : []
  const ordered = board.lanes.map((lane, position) => ({ lane: normalizeLane(lane), position }))
  return [...unassigned, ...ordered]
}

export const settingsOf = (state: Phase999State): Record<string, string | undefined> => ({
  [SETTING_VERSION]: String(state.version),
  [SETTING_UPDATED_AT]: state.updatedAt,
  [SETTING_SCAN_FAILURES]: JSON.stringify(state.snapshot.failures ?? []),
  [SETTING_BOARD_PREFERENCES]: JSON.stringify(state.boardPreferences ?? {}),
  [SETTING_SCANNED_AT]: state.snapshot.scannedAt,
  [SETTING_THEME]: state.themeId,
  [SETTING_ONBOARDING_SKIPPED]: state.onboardingSkipped ? 'true' : undefined,
  [SETTING_DEFAULT_AGENT_ORCHESTRATOR_PROMPT]: state.defaultAgentOrchestratorPrompt
})

export const listChanges = (next: string[], previous: string[]) => ({
  added: next.filter((entry) => !previous.includes(entry)),
  removed: previous.filter((entry) => !next.includes(entry))
})

const patchBoard = (
  state: Phase999State,
  projectPath: string,
  patch: (board: ProjectBoard) => ProjectBoard
): Phase999State => {
  const board = state.boards?.[projectPath] ?? { lanes: [], tickets: [] }
  return { ...state, boards: { ...state.boards, [projectPath]: patch(board) } }
}

const upserted = <T extends { id: string }>(entries: T[], stored: T) => {
  const exists = entries.some((entry) => entry.id === stored.id)
  return exists ? entries.map((entry) => (entry.id === stored.id ? stored : entry)) : [...entries, stored]
}

export const withStoredTicket = (state: Phase999State, projectPath: string, ticket: Ticket) => {
  const stored = structuredClone(ticket)
  return patchBoard(state, projectPath, (board) => ({ ...board, tickets: upserted(board.tickets, stored) }))
}

export const withoutTicket = (state: Phase999State, ticketId: string): Phase999State => {
  const boards = Object.entries(state.boards ?? {}).map(([projectPath, board]) => {
    const tickets = board.tickets.filter((ticket) => ticket.id !== ticketId)
    return [projectPath, { ...board, tickets }]
  })
  return { ...state, boards: Object.fromEntries(boards) }
}

export const withStoredLane = (state: Phase999State, projectPath: string, lane: SwimLane) => {
  const stored = structuredClone(lane)
  return patchBoard(state, projectPath, (board) =>
    lane.id === UNASSIGNED_LANE_ID ? { ...board, unassignedLane: stored } : { ...board, lanes: upserted(board.lanes, stored) }
  )
}

export const withoutLane = (state: Phase999State, projectPath: string, laneId: string) =>
  patchBoard(state, projectPath, (board) => ({ ...board, lanes: board.lanes.filter((lane) => lane.id !== laneId) }))

export const withLaneOrder = (state: Phase999State, projectPath: string, laneIds: string[]) =>
  patchBoard(state, projectPath, (board) => {
    const laneById = keyBy(board.lanes, (lane) => lane.id)
    const order = orderedIds([...laneById.keys()], laneIds)
    return { ...board, lanes: order.map((laneId) => laneById.get(laneId)!) }
  })

export const withStoredProject = (state: Phase999State, stored: ProjectRecord): Phase999State => {
  const projects = state.snapshot.projects.map((project) =>
    project.path === stored.path ? structuredClone(stored) : project
  )
  return { ...state, snapshot: { ...state.snapshot, projects } }
}

const laneChangesOf = (board: ProjectBoard, baselineBoard: ProjectBoard) => {
  const lanes = positionedLanes(board)
  const baselineLanes = keyBy(positionedLanes(baselineBoard), (entry) => entry.lane.id)
  const keptLaneIds = new Set(lanes.map((entry) => entry.lane.id))
  return {
    save: lanes.filter((entry) => !sameRow(entry, baselineLanes.get(entry.lane.id))),
    delete: [...baselineLanes.keys()].filter((laneId) => !keptLaneIds.has(laneId))
  }
}

const ticketChangeOf = (ticket: Ticket, baselineTicket: Ticket | undefined) => {
  const saved = withoutStoreOwnedFields(ticket)
  const editedFields = baselineTicket ? changedFields(saved, withoutStoreOwnedFields(baselineTicket)) : saved
  const changed = Object.keys(editedFields).filter((name) => name !== 'id')
  return { ticket: saved, changed }
}

const ticketChangesOf = (board: ProjectBoard, baselineBoard: ProjectBoard) => {
  const baselineTickets = keyBy(baselineBoard.tickets, (ticket) => ticket.id)
  const keptTicketIds = new Set(board.tickets.map((ticket) => ticket.id))
  const ticketChanges = board.tickets.map((ticket) => ticketChangeOf(ticket, baselineTickets.get(ticket.id)))
  return {
    save: ticketChanges.filter(({ changed }) => changed.length > 0),
    delete: [...baselineTickets.keys()].filter((ticketId) => !keptTicketIds.has(ticketId))
  }
}

const settingChangesOf = (state: Phase999State, baseline: Phase999State | undefined) => {
  const baselineSettings = baseline ? settingsOf(baseline) : {}
  const changedSettings = Object.entries(settingsOf(state)).filter(
    ([key, value]) => value !== undefined && value !== baselineSettings[key]
  )
  return Object.fromEntries(changedSettings)
}

export const stateChangesOf = (state: Phase999State, baseline: Phase999State | undefined) => {
  const { projects } = state.snapshot
  const baselineProjects = keyBy(baseline?.snapshot.projects ?? [], (project) => project.path)
  const keptProjectPaths = new Set(projects.map((project) => project.path))
  const boardChanges = projects.flatMap(({ path: projectPath }) => {
    const board = state.boards?.[projectPath]
    if (!board) return []
    const baselineBoard = baseline?.boards?.[projectPath] ?? { lanes: [], tickets: [] }
    const lanes = laneChangesOf(board, baselineBoard)
    const tickets = ticketChangesOf(board, baselineBoard)
    const changeCount = lanes.save.length + lanes.delete.length + tickets.save.length + tickets.delete.length
    return changeCount > 0 ? [[projectPath, { lanes, tickets }]] : []
  })
  return {
    projects: {
      save: projects.filter((project) => !sameRow(project, baselineProjects.get(project.path))),
      delete: [...baselineProjects.keys()].filter((projectPath) => !keptProjectPaths.has(projectPath))
    },
    boards: Object.fromEntries(boardChanges),
    scanDirectories: listChanges(state.scanDirectories, baseline?.scanDirectories ?? []),
    hiddenPaths: listChanges(state.hiddenPaths, baseline?.hiddenPaths ?? []),
    thirdPartyPaths: listChanges(state.thirdPartyPaths, baseline?.thirdPartyPaths ?? []),
    settings: settingChangesOf(state, baseline)
  }
}
