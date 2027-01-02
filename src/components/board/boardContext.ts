import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useOpenInStore } from '@/stores/openIn'
import { useProjectsStore } from '@/stores/projects'
import { useMachinesStore } from '@/stores/machines'
import { useModelsStore } from '@/stores/models'
import type { OpenInTarget } from '@/shared/openInTargets'
import { autoRunAgentFor, autoRunTerminalFor, knownAutoRunDefaults } from '@/shared/autoRun'
import {
  activeWorkflow,
  availableAgents,
  boardLaneById,
  boardLaneColumns,
  currentLaneOf,
  boardLanesWithUnassigned,
  orchestratorPromptContext,
  toggleHiddenLane,
  type BoardFilterControl,
  type BoardPreferencesUpdate,
  GITHUB_IMPORT_LANE_ID,
  isBuiltInLane,
  NO_WORKFLOW_LANE_ID,
  workflowLockedReason,
  type Agent,
  type LaneMarkdownKind,
  type SwimLane,
  type Ticket,
  type User
} from '@/shared/projectTypes'

export type BoardViewMode = 'lanes' | 'graph' | 'queue'

// BoardView and its children all sit on the same board route, so each reads the
// board from the route + store itself rather than having it prop-drilled down.
export const useBoardContext = () => {
  const route = useRoute()
  const store = useProjectsStore()
  const openInStore = useOpenInStore()
  const machines = useMachinesStore()
  const models = useModelsStore()
  void models.loadOnce()

  const projectPath = computed(() => decodeURIComponent(String(route.params.projectPath)))
  const project = computed(() => store.projects.find((entry) => entry.path === projectPath.value))
  const projectName = computed(() => store.projectName(projectPath.value))
  const board = computed(() => store.board(projectPath.value))
  const activeWorkflowLockedReason = computed(() => workflowLockedReason(activeWorkflow(board.value)))

  const globalRulesSavers = computed(() => {
    const savedBoardPath = projectPath.value
    const saverFor = (kind: LaneMarkdownKind) => (rules: string[]) => store.setGlobalRules(savedBoardPath, kind, rules)
    return { agent: saverFor('agent'), orchestrator: saverFor('orchestrator') }
  })

  // The unassigned column is prepended for rendering but kept out of board.lanes,
  // so it carries its own agent prompt without ever becoming deletable.
  const laneColumns = computed(() => boardLaneColumns(board.value))
  const optionalChipLanes = computed(() =>
    laneColumns.value.filter((lane) => !isBuiltInLane(lane.id) && lane.id !== GITHUB_IMPORT_LANE_ID)
  )

  const users = computed<User[]>(() => store.state.users ?? [])
  const assigneeName = (assigneeId?: string) =>
    users.value.find((user) => user.id === assigneeId)?.name ?? 'Unassigned'

  const agents = computed<Agent[]>(() => availableAgents(store.state, models.detected))

  // Widths, hidden columns and card fields are this user's view of a shared
  // board, so they persist alongside the board rather than in component state.
  const preferences = computed(() => store.boardPreferences(projectPath.value))

  const savePreferences = (update: BoardPreferencesUpdate) => store.saveBoardPreferences(projectPath.value, update)

  const isKnownMachine = (machineRef: string) => !machines.loaded || machines.isKnown(machineRef)
  const autoRunDefaults = computed(() =>
    knownAutoRunDefaults(preferences.value.autoRunDefaults, agents.value, isKnownMachine)
  )

  const hiddenLaneIds = computed(() => new Set(preferences.value.hiddenLaneIds))
  const laneIsHidden = (laneId: string) => hiddenLaneIds.value.has(laneId)
  const toggleLaneVisibility = (laneId: string) =>
    savePreferences((current) => toggleHiddenLane(current, laneId))
  const keepLaneHidden = (laneId: string) =>
    savePreferences((current) =>
      current.hiddenLaneIds.includes(laneId) ? current : toggleHiddenLane(current, laneId)
    )

  const showsFilterControl = (control: BoardFilterControl) =>
    !preferences.value.hiddenFilterControls.includes(control)

  const laneTicketTotal = (laneId: string) =>
    board.value.tickets.filter((ticket) => ticket.laneId === laneId).length

  const editLane = (lane: SwimLane, patch: Partial<Omit<SwimLane, 'id'>>) => {
    if (activeWorkflowLockedReason.value) return
    void store.updateLane(projectPath.value, lane.id, patch)
  }

  const laneName = (laneId: string) => boardLaneById(board.value, laneId)?.name ?? laneId

  const laneNextLaneId = (laneId: string) => boardLaneById(board.value, laneId)?.nextLaneId ?? ''

  const nextLaneOptionsFor = (currentLaneId: string) =>
    laneColumns.value.filter((lane) => lane.id !== currentLaneId && lane.id !== NO_WORKFLOW_LANE_ID)

  const pickableLanes = (currentLaneId?: string) => {
    const offersNoWorkflow = currentLaneId === NO_WORKFLOW_LANE_ID || !laneIsHidden(NO_WORKFLOW_LANE_ID)
    return laneColumns.value.filter((lane) => lane.id !== NO_WORKFLOW_LANE_ID || offersNoWorkflow)
  }

  // A ticket's prompt is built from its own lane, so the same ticket produces a
  // different instruction once it moves column.
  const laneOfTicket = (ticket: Ticket) => currentLaneOf(board.value, ticket)

  const promptContext = (ticket: Ticket) => ({
    assigneeName: ticket.assigneeId ? assigneeName(ticket.assigneeId) : undefined,
    projectPath: projectPath.value,
    projectName: projectName.value,
    lanes: boardLanesWithUnassigned(board.value),
    globalAgentRules: board.value.globalAgentRules,
    standingAnswers: board.value.standingAnswers,
    variables: board.value.variables,
    ...store.ticketTracker
  })

  const autoRunTerminal = (lane: SwimLane) => autoRunTerminalFor(lane, autoRunDefaults.value, openInStore.selectedId)

  const autoRunAgent = (lane: SwimLane) => autoRunAgentFor(lane, autoRunDefaults.value, agents.value)

  const orchestratorContextFor = (terminal: Pick<OpenInTarget, 'id' | 'label'>, boardPath = projectPath.value) => ({
    ...orchestratorPromptContext(store.board(boardPath), boardPath, terminal, store.state.defaultAgentOrchestratorPrompt ?? '', store.ticketTracker),
    projectName: store.projectName(boardPath)
  })

  const appDefaultOrchestratorPromptFor = (lane: SwimLane) => orchestratorContextFor(autoRunTerminal(lane)).appDefaultPrompt

  return {
    store,
    openInStore,
    projectPath,
    projectName,
    project,
    board,
    activeWorkflowLockedReason,
    globalRulesSavers,
    laneColumns,
    optionalChipLanes,
    users,
    assigneeName,
    agents,
    preferences,
    savePreferences,
    autoRunDefaults,
    laneIsHidden,
    toggleLaneVisibility,
    keepLaneHidden,
    showsFilterControl,
    laneTicketTotal,
    editLane,
    laneName,
    laneNextLaneId,
    nextLaneOptionsFor,
    pickableLanes,
    laneOfTicket,
    promptContext,
    autoRunTerminal,
    autoRunAgent,
    orchestratorContextFor,
    appDefaultOrchestratorPromptFor
  }
}
