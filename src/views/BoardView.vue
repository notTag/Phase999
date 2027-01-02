<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { moveFocusWithArrow } from '@/arrowNavigation'

import { lockedControl } from '@/components/lockedAttributes'
import TicketGraph from '@/components/TicketGraph.vue'
import MessageBanners from '@/components/MessageBanners.vue'
import MetricsPanel from '@/components/MetricsPanel.vue'
import UiSettingsPanel from '@/components/UiSettingsPanel.vue'
import AutoRunConfirmModal from '@/components/board/AutoRunConfirmModal.vue'
import LeadOrchestratorSettings from '@/components/board/LeadOrchestratorSettings.vue'
import StandingAnswersSettings from '@/components/board/StandingAnswersSettings.vue'
import VariablesSettings from '@/components/board/VariablesSettings.vue'
import AutoRunDefaultsSettings from '@/components/board/AutoRunDefaultsSettings.vue'
import { HEADLESS_AUTO_RUN_ID, autoRunStartPicks, type AutoRunChoice, type AutoRunPicks } from '@/shared/autoRun'
import BoardFilters from '@/components/board/BoardFilters.vue'
import BoardLanes from '@/components/board/BoardLanes.vue'
import BoardTitlebar from '@/components/board/BoardTitlebar.vue'
import WorkflowsSettings from '@/components/WorkflowsSettings.vue'
import ConfirmDeleteModal from '@/components/board/ConfirmDeleteModal.vue'
import DisplaySettings from '@/components/board/DisplaySettings.vue'
import LaneSettingsModal from '@/components/board/LaneSettingsModal.vue'
import NewTicketModal, { type TicketDraft, type TicketDraftSave } from '@/components/board/NewTicketModal.vue'
import OpenTabModal from '@/components/board/OpenTabModal.vue'
import QuestionsModal from '@/components/board/QuestionsModal.vue'
import ReleaseDialog from '@/components/board/ReleaseDialog.vue'
import TrashModal from '@/components/board/TrashModal.vue'
import TicketModal from '@/components/board/TicketModal.vue'
import LaunchQueue from '@/components/board/LaunchQueue.vue'
import LaneContextMenu from '@/components/board/LaneContextMenu.vue'
import TicketContextMenu from '@/components/board/TicketContextMenu.vue'
import WorkflowMoveDialog from '@/components/board/WorkflowMoveDialog.vue'
import { useBoardContext, type BoardViewMode } from '@/components/board/boardContext'
import { useBoardFilters } from '@/components/board/useBoardFilters'
import { useBoardContextMenus } from '@/components/board/useBoardContextMenus'
import { useUnsavedLaneSizes } from '@/components/board/useUnsavedLaneSizes'
import { useBoardQuestions } from '@/components/board/useBoardQuestions'
import { usePullRequestRecheck } from '@/components/board/usePullRequestRecheck'
import { useAgentFileLanes } from '@/components/board/useLaunchProblems'
import { useTicketSelection } from '@/components/board/useTicketSelection'
import { hideThenFocusNeighbour, type MenuPoint } from '@/components/board/useFloatingMenu'
import { NO_NEIGHBOURS, neighbourIds } from '@/components/board/neighbourIds'
import { useLeadLaunch } from '@/components/board/leadLaunch'
import { copyImagesToTicket, saveImageFiles } from '@/components/board/ticketImages'
import { selectedSettingsSection, uiDemoPanelOpen } from '@/uiDemo'
import { phase999Api } from '@/services/phase999Api'
import type { LanePromptFolderStatus } from '@/shared/bridgeApi'
import { errorMessage } from '@/shared/errorMessage'
import { TERMINAL_TARGETS } from '@/shared/openInTargets'
import { RELEASE_LANE_ID } from '@/shared/release'
import { useMachinesStore } from '@/stores/machines'
import { undeliveredTicketAgentAnswers } from '@/stores/questions'
import { agentLaunchLabel, scriptLaunchOf, withRebuildAtTurn } from '@/stores/agentRuns'
import { laneScriptRefusal } from '@/stores/laneScripts'
import { alreadyWaitingNotice, isWaitingToStart } from '@/stores/startQueue'
import { usePromptProposalsStore } from '@/stores/promptProposals'
import { useReleaseStore } from '@/stores/release'
import {
  autoRunUsesWorktrees,
  buildAutoRunLaunch,
  buildHeadlessAutoRunEntry,
  buildHeadlessOrchestratorLaunch,
  buildHeadlessLeadOrchestratorLaunch,
  buildLeadOrchestratorLaunch,
  canRunInBackground,
  headlessOrchestratorEntries,
  type HeadlessAutoRunEntry,
  buildOrchestratorLaunch,
  buildScriptLaunch,
  orchestratorSessionName,
  carriedTickets,
  effectiveMachine,
  findAgent,
  heldTicketsText,
  isAgentRunningOn,
  isHeld,
  isInNoWorkflow,
  isRemoteMachine,
  isTicketOnActiveWorkflow,
  joinNotices,
  knownSessionWindows,
  launchOnMachine,
  isScriptRun,
  laneLaunchPlan,
  laneRunner,
  LOCAL_MACHINE,
  orchestratorAgentChoice,
  skippedRunsNotice,
  ticketMachinesHost,
  splitRunnable,
  ticketsToRun,
  workflowMoveSplit,
  TICKET_DESCRIPTION_TEMPLATE,
  NO_WORKFLOW_LANE_ID,
  UNASSIGNED_LANE_ID,
  UNASSIGNED_LANE_NAME,
  type Agent,
  type AutoRunLaunchEntry,
  type GraphPosition,
  type LaneLaunchPlan,
  type LaneScriptLaunch,
  type Question,
  type SessionWindowChoice,
  type SwimLane,
  type Ticket,
  type WorkflowSummary
} from '@/shared/projectTypes'

const router = useRouter()
const {
  store,
  projectPath,
  projectName,
  project,
  board,
  activeWorkflowLockedReason,
  laneColumns,
  agents,
  autoRunDefaults,
  openInStore,
  laneIsHidden,
  keepLaneHidden,
  editLane,
  preferences,
  autoRunTerminal,
  orchestratorContextFor
} = useBoardContext()
const machines = useMachinesStore()
const { leadLaunchInputs } = useLeadLaunch()
useAgentFileLanes()
onMounted(() => void machines.loadOnce().catch(() => undefined))

const {
  filterQuery,
  showOnlyMine,
  filterLaneIds,
  shownLanes,
  activeFilterLaneIds,
  laneFilterNarrows,
  lanesNarrowed,
  visibleLanes,
  ticketsInLane,
  visibleTickets,
  filtersActive,
  clearFilters,
  clearFilterOf
} = useBoardFilters({ board, laneColumns, laneIsHidden, projectPath, userId: () => store.state.userId })

const releases = useReleaseStore()
const releaseDialogOpen = ref(false)

const titlebarComponent = ref<InstanceType<typeof BoardTitlebar> | null>(null)
const openTabModalOpen = ref(false)
const openTabModalComponent = ref<InstanceType<typeof OpenTabModal> | null>(null)
const openTabLaneId = ref<string>()
const showOpenTabs = (laneId?: string) => {
  openTabLaneId.value = laneId
  openTabModalOpen.value = true
}
const focusOpenTabOpener = () => {
  const laneId = openTabLaneId.value
  const isLaneButtonFocused = laneId !== undefined && lanesComponent.value?.focusOpenTab(laneId)
  if (!isLaneButtonFocused) titlebarComponent.value?.focusOpenTab()
}
watch(
  openTabModalOpen,
  (isOpen) => {
    if (!isOpen) focusOpenTabOpener()
  },
  { flush: 'post' }
)
const trashOpen = ref(false)
const trashModalComponent = ref<InstanceType<typeof TrashModal> | null>(null)
watch(
  trashOpen,
  (isOpen) => {
    if (!isOpen) filtersComponent.value?.focusTrash()
  },
  { flush: 'post' }
)
const questionsOpen = ref(false)
const { openCount: openQuestionTotal } = useBoardQuestions(projectPath, board)
const closeQuestions = async () => {
  questionsOpen.value = false
  await nextTick()
  titlebarComponent.value?.focusQuestions()
}
const openTicketOfQuestion = (ticketId: string) => {
  questionsOpen.value = false
  openTicketId.value = ticketId
}
const releaseLane = computed(() => laneColumns.value.find((lane) => lane.id === RELEASE_LANE_ID))
const releaseLaneTicketCount = computed(
  () => board.value.tickets.filter((ticket) => ticket.laneId === RELEASE_LANE_ID).length
)
watch(
  [projectPath, () => store.loaded],
  ([path, loaded]) => {
    releaseDialogOpen.value = false
    openTabModalOpen.value = false
    trashOpen.value = false
    questionsOpen.value = false
    if (loaded) void releases.load(path).catch(() => undefined)
  },
  { immediate: true }
)

const githubUrl = computed(() => project.value?.githubUrl)
const pullingIssues = computed(() => Boolean(store.githubLoading[projectPath.value]))

const boardView = ref<BoardViewMode>('lanes')
const unsavedLaneSizes = useUnsavedLaneSizes(projectPath)
const ticketModalView = computed(() => (boardView.value === 'graph' ? 'graph' : 'lanes'))

const filtersComponent = ref<InstanceType<typeof BoardFilters> | null>(null)
const lanesComponent = ref<InstanceType<typeof BoardLanes> | null>(null)
const ticketModalComponent = ref<InstanceType<typeof TicketModal> | null>(null)
const laneSettingsComponent = ref<InstanceType<typeof LaneSettingsModal> | null>(null)

const openTicketId = ref<string | null>(null)
const openLaneId = ref<string | null>(null)

const ticketDraft = ref<TicketDraft | null>(null)
// Set when a new ticket's staged images fail to upload: shown on that ticket's
// modal only, even if another ticket was open when the upload failed.
const newTicketImageError = ref<{ ticketId: string; message: string } | null>(null)
watch(openTicketId, (ticketId) => {
  if (!ticketId) newTicketImageError.value = null
})
const openTicketImageError = computed(() => {
  const uploadError = newTicketImageError.value
  return uploadError?.ticketId === openTicketId.value ? uploadError.message : null
})

// Blob URLs pin their File in memory until revoked, so a closed or replaced
// draft releases every preview it made.
watch(ticketDraft, (_draft, previousDraft) => {
  previousDraft?.images.forEach((stagedImage) => URL.revokeObjectURL(stagedImage.previewUrl))
})
const laneDraftName = ref<string | null>(null)
// Set when the graph's "+ Add swim lane" opened the prompt: where the new node lands.
const laneDraftGraphPosition = ref<GraphPosition>()
watch(laneDraftName, (name) => {
  if (name === null) laneDraftGraphPosition.value = undefined
})

const openTicket = computed(() => board.value.tickets.find((ticket) => ticket.id === openTicketId.value) ?? null)
const openLane = computed(() => laneColumns.value.find((lane) => lane.id === openLaneId.value) ?? null)

const promptProposals = usePromptProposalsStore()
const readPromptProposals = () => {
  if (store.loaded) void promptProposals.load(projectPath.value)
}
const readPromptProposalsUnlessLaneOpen = () => {
  if (!openLane.value) readPromptProposals()
}
watch([projectPath, () => store.loaded, () => openLane.value?.id], readPromptProposals, { immediate: true })
watch(
  () => openLane.value?.id,
  (laneId, closedLaneId) => {
    if (!laneId && closedLaneId) lanesComponent.value?.focusLaneSettings(closedLaneId)
  },
  { flush: 'post' }
)

const openTicketNeighbours = computed(() => {
  const ticket = openTicket.value
  if (!ticket || ticketPendingDeletion.value || ticketPendingKill.value) return NO_NEIGHBOURS
  const laneTicketIds = ticketsInLane(ticket.laneId).map((laneTicket) => laneTicket.id)
  return neighbourIds(laneTicketIds, ticket.id)
})

const withoutNoWorkflow = (lanes: SwimLane[]) => lanes.filter((lane) => lane.id !== NO_WORKFLOW_LANE_ID)

const openLaneNeighbours = computed(() => {
  if (lanePendingDeletion.value) return NO_NEIGHBOURS
  const boardLaneIds = withoutNoWorkflow(visibleLanes.value).map((lane) => lane.id)
  return neighbourIds(boardLaneIds, openLaneId.value)
})

const anyModalOpen = computed(
  () =>
    Boolean(
      openTicketId.value ||
        openLaneId.value ||
        ticketDraft.value ||
        laneDraftName.value !== null ||
        autoRunConfirmRequest.value ||
        releaseDialogOpen.value ||
        openTabModalOpen.value ||
        trashOpen.value ||
        questionsOpen.value ||
        ticketPendingDeletion.value ||
        ticketPendingKill.value ||
        lanePendingDeletion.value ||
        workflowMoveRequest.value
    )
)

// ponytail: in-memory only — a pick for the next run, not ticket data. Persist
// it (store or board preferences) if it should survive leaving the board.
const { selectedTicketIds, clearSelection, deselectTickets, toggleTicketSelected, selectTicketRange } = useTicketSelection(
  (laneId) => ticketsInLane(laneId).map((ticket) => ticket.id)
)
watch(projectPath, clearSelection)

const { ticketMenu, laneMenu, closeMenus, showTicketMenu, showLaneMenu } = useBoardContextMenus()
const ticketMenuTargets = computed(() => {
  const menu = ticketMenu.value
  return menu ? carriedTickets(menu.ticketId, selectedTicketIds.value, visibleTickets.value) : []
})

watch(ticketMenuTargets, (targets) => {
  if (targets.length === 0) ticketMenu.value = null
})

const openTicketMenu = (position: MenuPoint, ticketId: string) => {
  if (anyModalOpen.value) return
  filtersComponent.value?.closeContextMenu()
  showTicketMenu(position, ticketId)
}

const openLaneMenu = (position: MenuPoint, laneId: string) => {
  if (anyModalOpen.value) return
  filtersComponent.value?.closeContextMenu()
  showLaneMenu(position, laneId)
}

const laneMenuTarget = computed(() => visibleLanes.value.find((lane) => lane.id === laneMenu.value?.laneId) ?? null)

watch(laneMenuTarget, (lane) => {
  if (!lane) laneMenu.value = null
})

const dismissLaneMenu = () => {
  laneMenu.value = null
}

const focusLaneHeading = async (laneId: string) => {
  await nextTick()
  if (contextMenuOpen()) return
  document.querySelector<HTMLElement>(`.lane[data-lane-id="${laneId}"] .lane-heading[tabindex]`)?.focus()
}

const closeLaneMenu = () => {
  const menu = laneMenu.value
  laneMenu.value = null
  if (menu) void focusLaneHeading(menu.laneId)
}

const pickLaneMenuItem = (openFor: (laneId: string) => void) => {
  const menu = laneMenu.value
  laneMenu.value = null
  if (menu) openFor(menu.laneId)
}

const laneHeadings = () => [...document.querySelectorAll<HTMLElement>('.lane[data-lane-id] .lane-heading')]
const isHeadingOfLane = (laneId: string) => (heading: HTMLElement) =>
  heading.closest<HTMLElement>('.lane')?.dataset.laneId === laneId

const hideLane = (laneId: string) => {
  if (laneIsHidden(laneId)) return
  void hideThenFocusNeighbour(laneHeadings, isHeadingOfLane(laneId), () => keepLaneHidden(laneId))
}

const contextMenuOpen = () => Boolean(ticketMenu.value || laneMenu.value || filtersComponent.value?.contextMenuOpen())

const focusTicketCard = async (ticketId: string) => {
  await nextTick()
  if (contextMenuOpen()) return
  document.querySelector<HTMLElement>(`.ticket[data-ticket-id="${ticketId}"]`)?.focus()
}

const closeTicketMenu = () => {
  const menu = ticketMenu.value
  ticketMenu.value = null
  if (menu) void focusTicketCard(menu.ticketId)
}

const END_OF_LANE = { beforeTicketId: null, afterTicketId: null }

const moveMenuTicketsToLane = async (laneId: string) => {
  const menu = ticketMenu.value
  if (!menu) return
  const ticketsOutsideLane = ticketMenuTargets.value.filter((ticket) => ticket.laneId !== laneId)
  const ticketIdsToMove = ticketsOutsideLane.map((ticket) => ticket.id)
  ticketMenu.value = null
  await store.dropTickets(projectPath.value, ticketIdsToMove, laneId, END_OF_LANE)
  await focusTicketCard(menu.ticketId)
}

const openMenuTicket = () => {
  const menu = ticketMenu.value
  ticketMenu.value = null
  if (menu) openTicketId.value = menu.ticketId
}

const killMenuTicketAgent = () => {
  const [ticket] = ticketMenuTargets.value
  ticketMenu.value = null
  if (ticket) ticketPendingKill.value = ticket
}

const workflowMoveRequest = ref<{ workflow: WorkflowSummary; ticketIds: string[] } | null>(null)

const workflowMoveSplitNow = computed(() => {
  const request = workflowMoveRequest.value
  if (!request) return null
  const ticketById = new Map(board.value.tickets.map((ticket) => [ticket.id, ticket]))
  const requestedTickets = request.ticketIds.flatMap((ticketId) => ticketById.get(ticketId) ?? [])
  const isRunning = (ticket: Ticket) => isAgentRunningOn(store.agentRunning, ticket)
  return workflowMoveSplit(board.value, request.workflow, requestedTickets, isRunning)
})

const requestWorkflowMove = (workflow: WorkflowSummary) => {
  const ticketIds = ticketMenuTargets.value.map((ticket) => ticket.id)
  ticketMenu.value = null
  workflowMoveRequest.value = { workflow, ticketIds }
}

const confirmWorkflowMove = async (laneId: string) => {
  const movedIds = workflowMoveSplitNow.value?.movable.map((ticket) => ticket.id) ?? []
  workflowMoveRequest.value = null
  if (movedIds.length === 0) return
  await store.dropTickets(projectPath.value, movedIds, laneId, END_OF_LANE)
  const leftTheBoard = !isTicketOnActiveWorkflow(board.value, { laneId })
  if (leftTheBoard) deselectTickets(movedIds)
}

const switchBoardView = (view: BoardViewMode) => {
  boardView.value = view
  openTicketId.value = null
}

const ticketPendingDeletion = ref<Ticket | null>(null)

// The ticket can vanish underneath the confirm (agent, poll); drop the stale question.
watch(openTicket, (ticket) => {
  if (!ticket) ticketPendingDeletion.value = null
})

const confirmDeleteTicket = async () => {
  const ticket = ticketPendingDeletion.value
  ticketPendingDeletion.value = null
  if (!ticket) return
  openTicketId.value = null
  await store.removeTicket(projectPath.value, ticket.id)
}

const ticketPendingKill = ref<Ticket | null>(null)

const stopRunText = computed(() => {
  const ticketNumber = ticketPendingKill.value?.number
  if (isScriptRun(ticketPendingKill.value?.agentRun)) {
    return {
      action: 'Stop script',
      question: `Stop the script on #${ticketNumber}?`,
      effect: "Ends this ticket's script and everything it started. The run is saved as interrupted; Run starts it again."
    }
  }
  if (!ticketPendingKill.value?.agentRun?.sessionId) {
    return {
      action: 'Kill agent',
      question: `Kill the agent on #${ticketNumber}?`,
      effect:
        "Stops this ticket's agent and everything it started. Lane orchestrators and other tickets' agents keep running. The run is saved as interrupted; Run starts it again."
    }
  }
  return {
    action: 'Kill agent',
    question: `Kill the agent on #${ticketNumber}?`,
    effect:
      "Stops this ticket's agent session only. Lane orchestrators and other tickets' agents keep running. The run is saved as interrupted; Resume stays available."
  }
})

const confirmKillAgent = () => {
  const ticket = ticketPendingKill.value
  ticketPendingKill.value = null
  if (ticket) void store.killTicketAgentRun(projectPath.value, ticket)
}

const pullIssues = () => store.pullGithubIssues(projectPath.value)

usePullRequestRecheck(projectPath, githubUrl, (path) => store.refreshBoardPullRequests(path))

// Keyed on githubUrl too: on a deep link the project isn't loaded yet, so the
// pull waits for the url to show up instead of seeing "no repo" and skipping.
// The board route is reused across projects, hence a watch, not onMounted.
watch(
  [projectPath, githubUrl],
  ([path, url]) => {
    if (url) void store.autoPullGithubIssues(path)
  },
  { immediate: true }
)

watch(
  [projectPath, () => store.loaded],
  ([path, loaded]) => {
    if (loaded) void store.openOnDefaultWorkflow(path).catch(() => undefined)
  },
  { immediate: true }
)

// Unmounting a modal drops its own drafts and menus, so only the open flags reset here.
const closeModals = () => {
  openTicketId.value = null
  openLaneId.value = null
  ticketDraft.value = null
  laneDraftName.value = null
  autoRunConfirmRequest.value = null
  releaseDialogOpen.value = false
  openTabModalOpen.value = false
  trashOpen.value = false
  questionsOpen.value = false
  ticketPendingDeletion.value = null
  ticketPendingKill.value = null
  lanePendingDeletionId.value = null
  workflowMoveRequest.value = null
}

const openWorkflowsSettings = () => {
  selectedSettingsSection.value = 'workflows'
  uiDemoPanelOpen.value = true
}

const boardTicketCards = () => [...document.querySelectorAll<HTMLElement>('.board .ticket[data-ticket-id]')]

const isFilterShortcut = (event: KeyboardEvent) => {
  const hasCommandModifier = event.metaKey || event.ctrlKey
  return hasCommandModifier && event.shiftKey && event.key.toLowerCase() === 'f'
}

// The one Escape listener for the board and its children. Priority lives here,
// in order, rather than in listener registration order across components.
const handleBoardKeydown = (event: KeyboardEvent) => {
  if (isFilterShortcut(event)) {
    event.preventDefault()
    if (!anyModalOpen.value) filtersComponent.value?.focus()
    return
  }
  if (!anyModalOpen.value && !contextMenuOpen() && !uiDemoPanelOpen.value) {
    moveFocusWithArrow(event, boardTicketCards(), 'lanes')
  }
  if (event.key !== 'Escape') return
  const claimEscape = () => event.preventDefault()
  if (ticketMenu.value) {
    closeTicketMenu()
    return claimEscape()
  }
  if (laneMenu.value) {
    closeLaneMenu()
    return claimEscape()
  }
  if (workflowMoveRequest.value) {
    workflowMoveRequest.value = null
    return claimEscape()
  }
  // Claimed before anything else: an unhandled Escape leaves the board.
  if (lanesComponent.value?.cancelDragOnEscape()) return claimEscape()
  if (ticketModalComponent.value?.closeMenuOnEscape()) return claimEscape()
  if (laneSettingsComponent.value?.closeMenuOnEscape()) return claimEscape()
  if (openTabModalComponent.value?.closeConfirmOnEscape()) return claimEscape()
  if (trashModalComponent.value?.closeConfirmOnEscape()) return claimEscape()
  // The delete confirm sits on top of the ticket modal; Escape backs out of it alone.
  if (ticketPendingDeletion.value) {
    ticketPendingDeletion.value = null
    return claimEscape()
  }
  if (ticketPendingKill.value) {
    ticketPendingKill.value = null
    return claimEscape()
  }
  if (lanePendingDeletion.value) {
    lanePendingDeletionId.value = null
    return claimEscape()
  }
  if (questionsOpen.value) {
    void closeQuestions()
    return claimEscape()
  }
  if (anyModalOpen.value) {
    closeModals()
    return claimEscape()
  }
  if (filtersComponent.value?.closeMenuOnEscape()) return claimEscape()
  if (uiDemoPanelOpen.value) {
    uiDemoPanelOpen.value = false
    return claimEscape()
  }
  // The shortcut lands people in the filter, so Escape there should only leave
  // the filter, not the board. A search input's default Escape action clears
  // its value; preventDefault keeps the text.
  if (filtersComponent.value?.blurInputOnEscape(event.target)) return claimEscape()
  void router.push('/')
}

onMounted(() => {
  if (!store.state.snapshot.scannedAt) void store.load()
  window.addEventListener('keydown', handleBoardKeydown)
  window.addEventListener('focus', readPromptProposalsUnlessLaneOpen)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleBoardKeydown)
  window.removeEventListener('focus', readPromptProposalsUnlessLaneOpen)
  ticketDraft.value?.images.forEach((stagedImage) => URL.revokeObjectURL(stagedImage.previewUrl))
})

const startTicketDraft = (laneId = board.value.lanes[0]?.id ?? UNASSIGNED_LANE_ID) => {
  ticketDraft.value = { title: '', description: TICKET_DESCRIPTION_TEMPLATE, laneId, nextLaneId: null, images: [] }
}

const saveTicketDraft = async (draft: TicketDraftSave) => {
  // Staged Files are handed over in `draft`, so the previews can be revoked now.
  ticketDraft.value = null
  const ticketId = await store.addTicket(projectPath.value, draft.laneId, draft.title, draft.description, draft.completion)
  if (!ticketId || !draft.files.length) return
  const imageError = await saveImageFiles(projectPath.value, { id: ticketId }, draft.files)
  // The draft modal is gone, so show an upload failure on the ticket it belongs to.
  if (!imageError) return
  newTicketImageError.value = { ticketId, message: imageError }
  openTicketId.value = ticketId
}

let cloneInFlight = false

const cloneTicket = async (source: Ticket) => {
  if (cloneInFlight) return
  cloneInFlight = true
  try {
    const cloneId = await store.cloneTicket(projectPath.value, source.id)
    if (!cloneId) return
    if (source.images?.length) {
      const imageError = await copyImagesToTicket(projectPath.value, { id: cloneId }, source.images)
      if (imageError) newTicketImageError.value = { ticketId: cloneId, message: imageError }
    }
    const sourceStillOpen = openTicketId.value === source.id
    if (sourceStillOpen) openTicketId.value = cloneId
  } finally {
    cloneInFlight = false
  }
}

const startLaneDraftAt = (graphPosition: GraphPosition) => {
  laneDraftGraphPosition.value = graphPosition
  laneDraftName.value = ''
}

const saveLaneDraft = async () => {
  const name = (laneDraftName.value ?? '').trim()
  if (!name) return
  const graphPosition = laneDraftGraphPosition.value
  laneDraftName.value = null
  await store.addLane(projectPath.value, name, graphPosition ? { graphPosition } : {})
}

// Stored by id and looked up live, so a rename shows in the question and a lane
// removed underneath (poll, other window) drops the confirm by itself.
const lanePendingDeletionId = ref<string | null>(null)
const lanePendingDeletion = computed(
  () => laneColumns.value.find((lane) => lane.id === lanePendingDeletionId.value) ?? null
)

watch(activeWorkflowLockedReason, (lockedReason) => {
  if (!lockedReason) return
  laneDraftName.value = null
  lanePendingDeletionId.value = null
})

const pendingLaneTicketCount = computed(() => {
  const pendingLane = lanePendingDeletion.value
  if (!pendingLane) return 0
  return board.value.tickets.filter((ticket) => ticket.laneId === pendingLane.id).length
})

const pendingLanePromptFolder = ref<LanePromptFolderStatus | null>(null)
const trashPendingLanePromptFolder = ref(false)

watch(lanePendingDeletionId, async (laneId) => {
  pendingLanePromptFolder.value = null
  trashPendingLanePromptFolder.value = false
  if (!laneId) return
  const status = await phase999Api.lanePromptFolderStatus(projectPath.value, laneId).catch(() => null)
  if (lanePendingDeletionId.value === laneId) pendingLanePromptFolder.value = status
})

const promptFolderIsTrashable = computed(() => {
  const status = pendingLanePromptFolder.value
  return Boolean(status?.exists && !status.sharedWith)
})

const trashLanePromptFolder = async (laneProjectPath: string, lane: SwimLane, folder: string) => {
  try {
    await phase999Api.trashLanePromptFolder(laneProjectPath, lane.name)
  } catch (error) {
    store.error = `Lane deleted; couldn't remove ${folder}: ${errorMessage(error)}`
  }
}

const confirmDeleteLane = async () => {
  const lane = lanePendingDeletion.value
  const laneProjectPath = projectPath.value
  const wantsPromptFolderTrashed = trashPendingLanePromptFolder.value && promptFolderIsTrashable.value
  const promptFolderToTrash = wantsPromptFolderTrashed ? pendingLanePromptFolder.value?.folder : undefined
  lanePendingDeletionId.value = null
  if (!lane) return
  openLaneId.value = null
  await store.removeLane(laneProjectPath, lane.id)
  const laneWasDeleted = !store.board(laneProjectPath).lanes.some((boardLane) => boardLane.id === lane.id)
  if (promptFolderToTrash && laneWasDeleted) await trashLanePromptFolder(laneProjectPath, lane, promptFolderToTrash)
}

// Runs what the lane shows: an active filter narrows the batch, so the button
// never launches tickets the user cannot see. Checked tickets narrow it further.
const autoRunSplit = (lane: SwimLane) => {
  const visibleLaneTickets = ticketsInLane(lane.id)
  const candidates = ticketsToRun(visibleLaneTickets, selectedTicketIds.value)
  const held = candidates.filter((ticket) => isHeld(ticket, board.value))
  const waiting = candidates.filter((ticket) => isWaitingToStart(store, ticket))
  const startable = candidates.filter((ticket) => !held.includes(ticket) && !waiting.includes(ticket))
  return { ...splitRunnable(startable, lane.id, selectedTicketIds.value), held, waiting }
}

const runnableCountByLaneId = computed(
  () => new Map(laneColumns.value.map((lane) => [lane.id, autoRunSplit(lane).runnable.length]))
)
const autoRunTicketCount = (lane: SwimLane) => runnableCountByLaneId.value.get(lane.id) ?? autoRunSplit(lane).runnable.length

const autoRunConfirmRequest = ref<{ laneId: string; ticketIds?: string[]; startsOrchestratorOnly: boolean } | null>(null)
const autoRunConfirmLane = computed(() =>
  laneColumns.value.find((lane) => lane.id === autoRunConfirmRequest.value?.laneId)
)

const autoRunPlan = (lane: SwimLane) => laneLaunchPlan(lane, autoRunTicketCount(lane))

const autoRunConfirmSplit = (lane: SwimLane) => {
  const ticketIds = autoRunConfirmRequest.value?.ticketIds
  if (!ticketIds) return autoRunSplit(lane)
  const requestedTickets = board.value.tickets.filter((ticket) => ticketIds.includes(ticket.id) && !isInNoWorkflow(ticket))
  return { ...splitRunnable(requestedTickets, lane.id), held: [], waiting: [] }
}

const endWaitsOf = async (boardPath: string, tickets: Ticket[]) => {
  for (const ticket of tickets.filter((candidate) => isHeld(candidate, store.board(boardPath)))) {
    const ended = await store.endWaitForRun(boardPath, ticket)
    if (!ended) return false
  }
  return true
}

const leaveStartQueueToRun = async (boardPath: string, tickets: Ticket[]) => {
  for (const ticket of tickets) {
    const hasLeft = await store.leaveStartQueueToRun(boardPath, ticket)
    if (!hasLeft) return false
  }
  return true
}

const currentTickets = (boardPath: string, tickets: Ticket[]) => {
  const boardTickets = store.board(boardPath).tickets
  return tickets.map((ticket) => boardTickets.find((candidate) => candidate.id === ticket.id) ?? ticket)
}

const confirmAutoRunForLane = (lane: SwimLane) => {
  const plan = autoRunPlan(lane)
  if (plan.blockedReason) return
  autoRunConfirmRequest.value = { laneId: lane.id, startsOrchestratorOnly: plan.tickets === 'none' }
}

const confirmAutoRunForTicket = (ticket: Ticket) => {
  closeModals()
  autoRunConfirmRequest.value = { laneId: ticket.laneId, ticketIds: [ticket.id], startsOrchestratorOnly: false }
}

const rememberMachines = (lane: SwimLane, picks: AutoRunPicks) => {
  const startPicks = autoRunStartPicks(lane, autoRunDefaults.value, agents.value, openInStore.selectedId)
  const ticketMachineChanged = startPicks.machine !== picks.machine
  const orchestratorMachineChanged = startPicks.orchestratorMachine !== picks.orchestratorMachine
  const patch: Partial<SwimLane> = {
    ...(ticketMachineChanged && { autoRunHost: picks.machine }),
    ...(orchestratorMachineChanged && { orchestratorHost: picks.orchestratorMachine })
  }
  if (Object.keys(patch).length > 0) editLane(lane, patch)
}

const rememberSessionWindows = (changedSessionWindows: SessionWindowChoice) => {
  const sessionWindows = { ...knownSessionWindows(preferences.value.sessionWindows), ...changedSessionWindows }
  const hasChanges = Object.keys(changedSessionWindows).length > 0
  if (hasChanges) void store.saveSessionWindows(projectPath.value, changedSessionWindows)
  return sessionWindows
}

const machineForRun = (ticket: Ticket, picks: AutoRunPicks) => effectiveMachine(ticket, { autoRunHost: picks.machine })

const remoteHostLabel = (machineRef: string) => (isRemoteMachine(machineRef) ? machines.labelOf(machineRef) : undefined)

const watchedTicketsHost = (launchedMachineRefs: string[], picks: AutoRunPicks) => {
  const watchedMachineRefs = launchedMachineRefs.length > 0 ? launchedMachineRefs : [picks.machine]
  return ticketMachinesHost(watchedMachineRefs.map(remoteHostLabel))
}

const confirmAutoRunLane = async (picks: AutoRunChoice) => {
  const boardPath = projectPath.value
  const lane = autoRunConfirmLane.value
  const split = lane && autoRunConfirmSplit(lane)
  const startsOrchestratorOnly = autoRunConfirmRequest.value?.startsOrchestratorOnly ?? false
  const startsNow = autoRunConfirmRequest.value?.ticketIds !== undefined
  autoRunConfirmRequest.value = null
  if (!lane || !split) return
  rememberMachines(lane, picks)
  const sessionWindows = rememberSessionWindows(picks.changedSessionWindows)
  const agent = findAgent(agents.value, picks.agentId)
  const useWorktrees = autoRunUsesWorktrees(lane)
  const { skipped, held, waiting } = split
  const requestedTickets = startsOrchestratorOnly ? [] : split.runnable
  const heldNotice = held.length > 0 ? `Skipped ${heldTicketsText(held)}` : null
  const skippedNotice = joinNotices(skippedRunsNotice(skipped, lane.name), alreadyWaitingNotice(waiting, lane.name), heldNotice)
  if (requestedTickets.length === 0 && !startsOrchestratorOnly) {
    if (skippedNotice) store.notice = skippedNotice
    return
  }
  const { orchestrator } = laneLaunchPlan(lane, requestedTickets.length)
  const plan: LaneLaunchPlan = { orchestrator, tickets: startsOrchestratorOnly ? 'none' : laneRunner(lane, 'agent') }
  const scriptRefusal = await laneScriptRefusal({
    projectPath: boardPath,
    lane,
    plan,
    tickets: requestedTickets,
    machineOfTicket: (ticket) => machineForRun(ticket, picks),
    orchestratorMachine: picks.orchestratorMachine
  })
  if (scriptRefusal) {
    store.error = scriptRefusal
    return
  }
  const launchLabel = agentLaunchLabel(plan, picks.terminalId === HEADLESS_AUTO_RUN_ID)
  const trackerProblem = launchLabel && (await store.ticketTrackerProblem(launchLabel))
  if (trackerProblem) {
    store.error = trackerProblem
    return
  }
  const launchRequestedTickets = async () => {
    const hasLeftQueue = !startsNow || (await leaveStartQueueToRun(boardPath, requestedTickets))
    if (!hasLeftQueue) return false
    const waitsEnded = await endWaitsOf(boardPath, requestedTickets)
    if (!waitsEnded) return false
    const runnable = currentTickets(boardPath, requestedTickets).filter((ticket) => !isInNoWorkflow(ticket))
    const allLeftForNoWorkflow = requestedTickets.length > 0 && runnable.length === 0
    if (allLeftForNoWorkflow) return false
    const scripts = scriptLaunchOf(lane.id, plan, startsOrchestratorOnly ? split.runnable : runnable)
    deselectTickets(runnable.map((ticket) => ticket.id))
    return picks.terminalId === HEADLESS_AUTO_RUN_ID
      ? launchHeadlessAutoRun(boardPath, lane, agent, picks, runnable, useWorktrees, scripts, startsNow)
      : launchTerminalAutoRun(boardPath, lane, agent, picks, runnable, useWorktrees, sessionWindows, scripts, startsNow)
  }
  try {
    await store.withClaimedLane(boardPath, lane.id, launchRequestedTickets)
  } catch (error) {
    store.error = errorMessage(error)
  }
  if (skippedNotice) store.notice = joinNotices(store.notice, skippedNotice)
}

const launchHeadlessAutoRun = async (
  boardPath: string,
  lane: SwimLane,
  agent: Agent,
  picks: AutoRunChoice,
  runnable: Ticket[],
  useWorktrees: boolean,
  scripts: LaneScriptLaunch | undefined,
  startsNow: boolean
) => {
  const launchedAt = new Date().toISOString()
  const startsOrchestratorAgent = laneRunner(lane, 'orchestrator') === 'agent'
  const orchestratorChoice = startsOrchestratorAgent ? headlessOrchestratorChoice(agent, picks) : undefined
  const orchestratorName = orchestratorChoice && orchestratorSessionName(orchestratorChoice.agent, lane, boardPath)
  const orchestratorHost = orchestratorChoice && remoteHostLabel(picks.orchestratorMachine)
  const agentFileContext = await store.readLaneMarkdownContext(boardPath, lane, 'agent')
  const undeliveredAtLaunch = await undeliveredTicketAgentAnswers(boardPath)
  const headlessEntryFor = (ticket: Ticket, undeliveredAnswers: Question[], queuedEntry?: HeadlessAutoRunEntry): HeadlessAutoRunEntry => {
    const machine = queuedEntry ? LOCAL_MACHINE : machineForRun(ticket, picks)
    const remoteHost = remoteHostLabel(machine)
    const ticketContext = store.promptContextFor(ticket, boardPath)
    const ticketPromptContext = { ...ticketContext, agentFileContext, undeliveredAnswers, remoteHost, orchestratorHost, orchestratorName }
    const entry = buildHeadlessAutoRunEntry(ticket, lane, ticketPromptContext, useWorktrees, queuedEntry)
    return { ...entry, machine }
  }
  const entries = runnable.map((ticket) => {
    const entry = headlessEntryFor(ticket, undeliveredAtLaunch)
    const rebuiltFor = async (ticketAtTurn: Ticket) => headlessEntryFor(ticketAtTurn, await undeliveredTicketAgentAnswers(boardPath), entry)
    return { ...entry, rebuiltFor }
  })
  const launchedContext = orchestratorChoice && (await headlessOrchestratorContext(boardPath, lane, entries, picks))
  const ticketsRunScripts = scripts?.runsTickets ?? false
  const orchestratorContext = launchedContext && { ...launchedContext, ticketsRunScripts, launchedAt }
  const orchestrator =
    orchestratorContext &&
    buildHeadlessOrchestratorLaunch(ticketsRunScripts ? { ...lane, orchestratorPollActive: true } : lane, headlessOrchestratorEntries(entries), orchestratorChoice, orchestratorContext, picks.orchestratorMachine)
  const lead =
    picks.startsLeadOrchestrator && orchestratorContext
      ? await leadLaunchInputs(boardPath, orchestratorChoice, orchestratorContext)
      : undefined
  const leadOrchestrator =
    lead && buildHeadlessLeadOrchestratorLaunch(lead.choice, lead.context, lead.board, picks.orchestratorMachine)
  return store.autoRunLaneHeadless(boardPath, lane.id, agent.id, picks.model, entries, useWorktrees, orchestrator, leadOrchestrator, scripts, !startsNow)
}

const headlessOrchestratorChoice = (agent: Agent, picks: AutoRunPicks) => {
  if (!picks.orchestratorAgentId) return undefined
  const orchestratorSettings = { orchestratorAgentId: picks.orchestratorAgentId, orchestratorModel: picks.orchestratorModel }
  const choice = orchestratorAgentChoice(orchestratorSettings, { agent, model: picks.model }, agents.value)
  return canRunInBackground(choice.agent) ? choice : undefined
}

const headlessOrchestratorContext = async (boardPath: string, lane: SwimLane, entries: HeadlessAutoRunEntry[], picks: AutoRunPicks) => {
  const generatedContext = orchestratorContextFor({ id: HEADLESS_AUTO_RUN_ID, label: 'Headless' }, boardPath)
  const [additionalContext, lanesWithAgentFileText] = await Promise.all([
    store.readLaneMarkdownContext(boardPath, lane, 'orchestrator'),
    store.lanesWithAgentFileText(boardPath, generatedContext.lanes)
  ])
  const launchedMachineRefs = entries.map(({ machine = LOCAL_MACHINE }) => machine)
  const ticketHost = watchedTicketsHost(launchedMachineRefs, picks)
  const placement = { orchestratorHost: remoteHostLabel(picks.orchestratorMachine), ticketHost }
  return { ...generatedContext, placement, additionalContext, lanesWithAgentFileText }
}

const launchTerminalAutoRun = async (
  boardPath: string,
  lane: SwimLane,
  agent: Agent,
  picks: AutoRunChoice,
  runnable: Ticket[],
  useWorktrees: boolean,
  sessionWindows: SessionWindowChoice,
  scripts: LaneScriptLaunch | undefined,
  startsNow: boolean
) => {
  const model = picks.model
  const chosenTerminal = TERMINAL_TARGETS.find((target) => target.id === picks.terminalId)
  const terminal = chosenTerminal ?? autoRunTerminal(lane)
  const generatedContext = orchestratorContextFor(terminal, boardPath)
  const ticketsRunScripts = scripts?.runsTickets ?? false
  const startsOrchestratorAgent = laneRunner(lane, 'orchestrator') === 'agent'
  const orchestratorMachine = startsOrchestratorAgent ? picks.orchestratorMachine : LOCAL_MACHINE
  const orchestratorHost = remoteHostLabel(orchestratorMachine)
  const orchestratorSettings = {
    orchestratorAgentId: picks.orchestratorAgentId || undefined,
    orchestratorModel: picks.orchestratorModel
  }
  const orchestratorChoice = orchestratorAgentChoice(orchestratorSettings, { agent, model }, agents.value)
  const orchestratorName = startsOrchestratorAgent
    ? orchestratorSessionName(orchestratorChoice.agent, lane, boardPath)
    : undefined
  const [agentFileContext, additionalContext, lanesWithAgentFileText, undeliveredAtLaunch] = await Promise.all([
    store.readLaneMarkdownContext(boardPath, lane, 'agent'),
    store.readLaneMarkdownContext(boardPath, lane, 'orchestrator'),
    store.lanesWithAgentFileText(boardPath, generatedContext.lanes),
    undeliveredTicketAgentAnswers(boardPath)
  ])
  const agentLaunchFor = (ticket: Ticket, undeliveredAnswers: Question[], queuedEntry?: AutoRunLaunchEntry) => {
    const machine = queuedEntry ? LOCAL_MACHINE : machineForRun(ticket, picks)
    const ticketPromptContext = {
      ...store.promptContextFor(ticket, boardPath),
      agentFileContext,
      undeliveredAnswers,
      remoteHost: remoteHostLabel(machine),
      orchestratorHost,
      orchestratorName
    }
    const launch = buildAutoRunLaunch(ticket, lane, agent, ticketPromptContext, useWorktrees, model, picks.autoApprove, queuedEntry)
    return launchOnMachine(launch, machine)
  }
  const launches = runnable.map((ticket) =>
    ticketsRunScripts ? buildScriptLaunch(ticket, lane) : withRebuildAtTurn(boardPath, agentLaunchFor(ticket, undeliveredAtLaunch), agentLaunchFor)
  )
  const machineRefs = launches.map(({ launch }) => launch.machine ?? LOCAL_MACHINE)
  const remotePaths = machines.remotePathsFor(boardPath, [...machineRefs, orchestratorMachine])
  const ticketHost = ticketsRunScripts ? undefined : watchedTicketsHost(machineRefs, picks)
  const placement = { orchestratorHost, ticketHost }
  const orchestratorContext = { ...generatedContext, placement, additionalContext, lanesWithAgentFileText, ticketsRunScripts }
  const leavesThisMac = Boolean(ticketHost || orchestratorHost)
  const needsPolling = leavesThisMac || ticketsRunScripts
  const orchestratorLane = needsPolling ? { ...lane, orchestratorPollActive: true } : lane
  const buildOrchestrator = () =>
    buildOrchestratorLaunch(
      orchestratorLane,
      launches,
      orchestratorChoice.agent,
      orchestratorContext,
      orchestratorChoice.model
    )
  const orchestrator = startsOrchestratorAgent ? buildOrchestrator() : undefined
  const lead = picks.startsLeadOrchestrator
    ? await leadLaunchInputs(boardPath, orchestratorChoice, orchestratorContext)
    : undefined
  const leadOrchestrator = lead && buildLeadOrchestratorLaunch(lead.choice, lead.context, lead.board)
  return store.autoRunLane(
    boardPath,
    lane.id,
    terminal.id,
    terminal.label,
    launches,
    useWorktrees,
    orchestrator,
    orchestratorMachine,
    remotePaths,
    leadOrchestrator,
    sessionWindows,
    false,
    undefined,
    scripts,
    startsNow ? undefined : {}
  )
}
</script>

<template>
  <BoardTitlebar
    ref="titlebarComponent"
    :project-title="projectName"
    :github-url="githubUrl"
    :pulling-issues="pullingIssues"
    :open-question-count="openQuestionTotal"
    @new-ticket="startTicketDraft()"
    @new-lane="laneDraftName = ''"
    @toggle-settings="uiDemoPanelOpen = !uiDemoPanelOpen"
    @pull-issues="pullIssues"
    @open-tab="showOpenTabs()"
    @questions="questionsOpen = true"
  />

  <UiSettingsPanel v-if="uiDemoPanelOpen">
    <template #metrics>
      <MetricsPanel :project-paths="[projectPath]" scope="board" />
    </template>
    <template #display>
      <DisplaySettings @filter-control-hidden="clearFilterOf" />
    </template>
    <template #autoRun>
      <AutoRunDefaultsSettings />
    </template>
    <template #leadOrchestrator>
      <LeadOrchestratorSettings :key="projectPath" />
    </template>
    <template #standingAnswers>
      <StandingAnswersSettings :key="projectPath" />
    </template>
    <template #variables>
      <VariablesSettings :key="projectPath" />
    </template>
    <template #workflows>
      <WorkflowsSettings :project-path="projectPath" />
    </template>
  </UiSettingsPanel>

  <main class="app-shell board-shell">
    <MessageBanners />

    <BoardFilters
      ref="filtersComponent"
      v-model:query="filterQuery"
      v-model:only-mine="showOnlyMine"
      v-model:filter-lane-ids="filterLaneIds"
      :shown-lanes="shownLanes"
      :active-filter-lane-ids="activeFilterLaneIds"
      :lane-filter-narrows="laneFilterNarrows"
      :visible-ticket-count="visibleTickets.length"
      :filters-active="filtersActive"
      :board-view="boardView"
      :context-menu-blocked="anyModalOpen"
      @context-menu="closeMenus"
      @filter-control-hidden="clearFilterOf"
      @clear="clearFilters"
      @switch-view="switchBoardView"
      @open-workflows="openWorkflowsSettings"
      @open-trash="trashOpen = true"
    />

    <TicketGraph
      v-if="boardView === 'graph'"
      :project-name="projectName"
      :lanes="withoutNoWorkflow(visibleLanes)"
      :board-lanes="withoutNoWorkflow(laneColumns)"
      :tickets="visibleTickets"
      :ticket-open="Boolean(openTicket)"
      @selection="openTicketId = null"
      @edit-lane="editLane"
      @add-lane="startLaneDraftAt"
    />
    <LaunchQueue v-else-if="boardView === 'queue'" @open-ticket="openTicketId = $event" />
    <section v-else-if="board.lanes.length === 0 && laneIsHidden(NO_WORKFLOW_LANE_ID)" class="board-empty">
      <p>No swim lanes yet.</p>
      <button v-bind="lockedControl(activeWorkflowLockedReason)" @click="laneDraftName = ''">Create swim lane</button>
    </section>

    <BoardLanes
      v-else
      ref="lanesComponent"
      :visible-lanes="visibleLanes"
      :visible-tickets="visibleTickets"
      :tickets-in-lane="ticketsInLane"
      :auto-run-ticket-count="autoRunTicketCount"
      :auto-run-plan="autoRunPlan"
      :lanes-narrowed="lanesNarrowed"
      :selected-ticket-ids="selectedTicketIds"
      :unsaved-lane-sizes="unsavedLaneSizes"
      @open-ticket="openTicketId = $event"
      @open-lane="openLaneId = $event"
      @open-tab="showOpenTabs"
      @auto-run="confirmAutoRunForLane"
      @release="releaseDialogOpen = true"
      @new-ticket="startTicketDraft"
      @new-lane="laneDraftName = ''"
      @toggle-selected="toggleTicketSelected"
      @select-range="selectTicketRange"
      @ticket-menu="openTicketMenu"
      @lane-menu="openLaneMenu"
    />
  </main>

  <TicketContextMenu
    v-if="ticketMenu && ticketMenuTargets.length > 0"
    :key="`${ticketMenu.ticketId}:${ticketMenu.position.x}:${ticketMenu.position.y}`"
    :tickets="ticketMenuTargets"
    :position="ticketMenu.position"
    @move-to-lane="moveMenuTicketsToLane"
    @pick-workflow="requestWorkflowMove"
    @open="openMenuTicket"
    @kill-agent="killMenuTicketAgent"
    @close="closeTicketMenu"
  />

  <LaneContextMenu
    v-if="laneMenu && laneMenuTarget"
    :key="`${laneMenu.laneId}:${laneMenu.position.x}:${laneMenu.position.y}`"
    :lane="laneMenuTarget"
    :position="laneMenu.position"
    @new-ticket="pickLaneMenuItem(startTicketDraft)"
    @open-settings="pickLaneMenuItem((laneId) => (openLaneId = laneId))"
    @hide="pickLaneMenuItem(hideLane)"
    @close="dismissLaneMenu"
  />

  <WorkflowMoveDialog
    v-if="workflowMoveRequest && workflowMoveSplitNow"
    :board="board"
    :workflow="workflowMoveRequest.workflow"
    :tickets="workflowMoveSplitNow.movable"
    :skipped="workflowMoveSplitNow.skipped"
    @cancel="workflowMoveRequest = null"
    @confirm="confirmWorkflowMove"
  />

  <NewTicketModal v-if="ticketDraft" :draft="ticketDraft" @close="ticketDraft = null" @save="saveTicketDraft" />

  <div v-if="laneDraftName !== null" class="modal-backdrop" @click.self="laneDraftName = null">
    <section class="modal lane-modal">
      <p class="eyebrow">New swim lane</p>
      <input v-model="laneDraftName" class="ticket-title-input" placeholder="Name" @keyup.enter="saveLaneDraft" />
      <div class="modal-actions">
        <button class="secondary" @click="laneDraftName = null">Cancel</button>
        <button :disabled="!laneDraftName.trim()" @click="saveLaneDraft">Add lane</button>
      </div>
    </section>
  </div>

  <TicketModal
    v-if="openTicket"
    ref="ticketModalComponent"
    :ticket="openTicket"
    :board-view="ticketModalView"
    :initial-image-error="openTicketImageError"
    :neighbours="openTicketNeighbours"
    @close="closeModals"
    @step="openTicketId = $event"
    @delete="ticketPendingDeletion = $event"
    @kill-agent="ticketPendingKill = $event"
    @clone="cloneTicket"
    @auto-run="confirmAutoRunForTicket"
  />

  <ConfirmDeleteModal
    v-if="ticketPendingDeletion"
    eyebrow="Delete ticket"
    question-id="delete-ticket-question"
    @cancel="ticketPendingDeletion = null"
    @confirm="confirmDeleteTicket"
  >
    <p id="delete-ticket-question">
      Are you sure you want to delete ticket #{{ ticketPendingDeletion.number }}?
    </p>
    <p class="confirm-detail">It goes to the trash. You can restore it from there.</p>
  </ConfirmDeleteModal>

  <ConfirmDeleteModal
    v-if="ticketPendingKill"
    :eyebrow="stopRunText.action"
    question-id="kill-agent-question"
    :confirm-label="stopRunText.action"
    @cancel="ticketPendingKill = null"
    @confirm="confirmKillAgent"
  >
    <p id="kill-agent-question">{{ stopRunText.question }}</p>
    <p class="field-hint">
      {{ stopRunText.effect }}
    </p>
  </ConfirmDeleteModal>

  <AutoRunConfirmModal
    v-if="autoRunConfirmLane"
    :lane="autoRunConfirmLane"
    :tickets="autoRunConfirmRequest?.startsOrchestratorOnly ? [] : autoRunConfirmSplit(autoRunConfirmLane).runnable"
    :starts-orchestrator-only="autoRunConfirmRequest?.startsOrchestratorOnly"
    :starts-now="autoRunConfirmRequest?.ticketIds !== undefined"
    :held-tickets="autoRunConfirmSplit(autoRunConfirmLane).held"
    @close="autoRunConfirmRequest = null"
    @confirm="confirmAutoRunLane"
  />

  <ReleaseDialog
    v-if="releaseDialogOpen && releaseLane"
    :lane="releaseLane"
    :project-path="projectPath"
    :lane-ticket-count="releaseLaneTicketCount"
    @close="releaseDialogOpen = false"
  />

  <OpenTabModal v-if="openTabModalOpen" ref="openTabModalComponent" :lane-id="openTabLaneId" @close="openTabModalOpen = false" />

  <TrashModal v-if="trashOpen" ref="trashModalComponent" @close="trashOpen = false" />

  <QuestionsModal v-if="questionsOpen" @close="closeQuestions" @open-ticket="openTicketOfQuestion" />

  <LaneSettingsModal
    v-if="openLane"
    ref="laneSettingsComponent"
    :lane="openLane"
    :neighbours="openLaneNeighbours"
    @close="openLaneId = null"
    @step="openLaneId = $event"
    @delete="lanePendingDeletionId = $event.id"
  />

  <ConfirmDeleteModal
    v-if="lanePendingDeletion"
    eyebrow="Delete lane"
    question-id="delete-lane-question"
    @cancel="lanePendingDeletionId = null"
    @confirm="confirmDeleteLane"
  >
    <p id="delete-lane-question">Are you sure you want to delete the {{ lanePendingDeletion.name }} lane?</p>
    <p v-if="pendingLaneTicketCount" class="field-hint">
      Its {{ pendingLaneTicketCount }} {{ pendingLaneTicketCount === 1 ? 'ticket' : 'tickets' }} will move to
      {{ UNASSIGNED_LANE_NAME }}.
    </p>
    <template v-if="pendingLanePromptFolder?.exists">
      <label class="checkbox-label">
        <input v-model="trashPendingLanePromptFolder" type="checkbox" :disabled="!promptFolderIsTrashable" />
        Also delete its prompt folder {{ pendingLanePromptFolder.folder }}
      </label>
      <p v-if="pendingLanePromptFolder.sharedWith" class="field-hint">
        Still used by {{ pendingLanePromptFolder.sharedWith.kind }} {{ pendingLanePromptFolder.sharedWith.name }}
      </p>
    </template>
  </ConfirmDeleteModal>
</template>
