<script setup lang="ts">
import { computed, ref } from 'vue'
import { useLingeringReveal } from '@/components/board/lingeringReveal'
import { lockedControl } from '@/components/lockedAttributes'
import LaneCardList from '@/components/LaneCardList.vue'
import TicketCard from '@/components/TicketCard.vue'
import { pageFindActive } from '@/pageFind'
import {
  DEFAULT_LANE_WIDTH,
  activeWorkflowId,
  hasUnseenAgentResult,
  isFullAuto,
  isBuiltInLane,
  isHeld,
  isInNoWorkflow,
  isWaiting,
  laneOverridesFullAuto,
  isReadyToMove,
  laneColumns,
  laneOrchestratorPrompt,
  laneScriptPath,
  scriptFileName,
  NO_WORKFLOW_LANE_ID,
  UNASSIGNED_LANE_ID,
  waitExplanation,
  waitLabel,
  type LaneLaunchPlan,
  type LaneMarkdownKind,
  type SwimLane,
  type Ticket
} from '@/shared/projectTypes'
import { autoRunStartsHeadless, orchestratorOnlyRunTooltip } from '@/shared/autoRun'
import { isProposalWaiting } from '@/shared/promptProposals'
import { RELEASE_LANE_ID } from '@/shared/release'
import { phase999Api } from '@/services/phase999Api'
import { isWaitingToStart } from '@/stores/startQueue'
import { useBoardContext } from './boardContext'
import { isContextMenuKey, keyboardMenuPoint, laneMenuPoint } from './contextMenuTrigger'
import type { MenuPoint } from './useFloatingMenu'
import LaneHeightResizeHandle from './LaneHeightResizeHandle.vue'
import LaneReleaseButton from './LaneReleaseButton.vue'
import { useLaneChangeSlide } from './useLaneChangeSlide'
import { useLaneDrag } from './useLaneDrag'
import { measureLaneElement, useLaneHeightResize } from './useLaneHeightResize'
import { useLaneResize } from './useLaneResize'
import { useLaunchProblems } from './useLaunchProblems'
import { usePromptProposals } from './usePromptProposals'
import { useTicketDrag } from './useTicketDrag'
import type { UnsavedLaneSizes } from './useUnsavedLaneSizes'

const props = defineProps<{
  visibleLanes: SwimLane[]
  visibleTickets: Ticket[]
  ticketsInLane: (laneId: string) => Ticket[]
  autoRunTicketCount: (lane: SwimLane) => number
  autoRunPlan: (lane: SwimLane) => LaneLaunchPlan
  lanesNarrowed: boolean
  selectedTicketIds: Set<string>
  unsavedLaneSizes: UnsavedLaneSizes
}>()
const emit = defineEmits<{
  openTicket: [ticketId: string]
  openLane: [laneId: string]
  openTab: [laneId: string]
  autoRun: [lane: SwimLane]
  release: []
  newTicket: [laneId: string]
  newLane: []
  toggleSelected: [ticketId: string]
  selectRange: [laneId: string, ticketId: string]
  ticketMenu: [point: MenuPoint, ticketId: string]
  laneMenu: [point: MenuPoint, laneId: string]
}>()

const {
  store,
  projectPath,
  board,
  activeWorkflowLockedReason,
  preferences,
  savePreferences,
  agents,
  assigneeName,
  laneName,
  autoRunTerminal,
  autoRunAgent,
  autoRunDefaults,
  appDefaultOrchestratorPromptFor
} = useBoardContext()

const { isLaunching, launchProblemOf, startLaneAgent, leaveStartQueue } = useLaunchProblems()
const waitOf = (ticket: Ticket) => {
  if (!isWaiting(ticket) || isInNoWorkflow(ticket)) return undefined
  const held = isHeld(ticket, board.value)
  return { held, label: waitLabel(ticket, held), explanation: waitExplanation(ticket, board.value) }
}
const showsOpenTab = phase999Api.canFocusTerminalTab()

const boardColumns = computed(() => laneColumns(board.value.lanes))

const columnTopIdByLaneId = computed(() => {
  const topIds = new Map<string, string>()
  for (const column of boardColumns.value) {
    for (const lane of column) topIds.set(lane.id, column[0].id)
  }
  return topIds
})

const columnTopId = (laneId: string) => columnTopIdByLaneId.value.get(laneId) ?? laneId

const titleOnlyWhenTruncated = (event: MouseEvent, fullName: string) => {
  const heading = event.currentTarget as HTMLElement
  const nameRange = document.createRange()
  nameRange.selectNodeContents(heading)
  const nameWidth = nameRange.getBoundingClientRect().width
  const headingWidth = heading.getBoundingClientRect().width
  const isTruncated = nameWidth > headingWidth
  if (isTruncated) heading.title = fullName
  else heading.removeAttribute('title')
}

const visibleColumns = computed(() => {
  const visibleLaneById = new Map(props.visibleLanes.map((lane) => [lane.id, lane]))
  const builtInColumns = props.visibleLanes.filter((lane) => isBuiltInLane(lane.id)).map((lane) => [lane])
  const visibleBoardColumns = boardColumns.value
    .map((column) => column.flatMap((lane) => visibleLaneById.get(lane.id) ?? []))
    .filter((column) => column.length > 0)
  return [...builtInColumns, ...visibleBoardColumns]
})

const { laneResize, laneWidth, startLaneResize, trackLaneResize, endLaneResize } = useLaneResize({
  projectPath,
  unsavedWidths: props.unsavedLaneSizes.widths,
  preferences,
  savePreferences,
  columnTopId
})

// Lane order is board data, shared by every user, so a move goes through the
// store rather than preferences. Only rendered lanes can be anchors; the
// helper's id anchoring keeps hidden lanes where they were.
const boardElement = ref<HTMLElement | null>(null)

const laneSelector = (laneId: string) => `[data-lane-id="${CSS.escape(laneId)}"]`

const {
  laneFlexGrow,
  startLaneHeightDrag,
  trackLaneHeightDrag,
  endLaneHeightResize,
  evenOutLaneHeights,
  resizeLaneHeightByKey,
  endLaneHeightKeyResize
} = useLaneHeightResize({
  projectPath,
  unsavedWeights: props.unsavedLaneSizes.heightWeights,
  preferences,
  savePreferences,
  measureLane: (laneId) => measureLaneElement(boardElement.value!.querySelector<HTMLElement>(laneSelector(laneId))!)
})

const laneHeightStyle = (laneId: string, column: SwimLane[]) => {
  const visibleLaneIds = column.map((lane) => lane.id)
  return { '--lane-height-weight': laneFlexGrow(laneId, visibleLaneIds) }
}

// A filtered board shows a subset of lanes, so a drop position among them is
// ambiguous against the full order — and with one lane, "before nothing" would
// send it to the end.
const laneCanMove = (laneId: string) =>
  !isBuiltInLane(laneId) && !props.lanesNarrowed && !activeWorkflowLockedReason.value

const {
  laneDrag,
  startTicketDraftFromHeading,
  startLaneDrag,
  trackLaneDrag,
  cancelLaneDrag,
  endLaneDrag,
  laneDragStyle,
  dropIndicatorStyle,
  laneKeyShortcuts,
  moveLaneByKeyboard
} = useLaneDrag({
  boardElement,
  board,
  visibleLanes: () => props.visibleLanes,
  visibleColumns,
  laneCanMove,
  placeLane: (laneId, placement) => store.placeLane(projectPath.value, laneId, placement),
  onNewTicket: (laneId) => emit('newTicket', laneId)
})

const { finishMotion, releaseCards } = useLaneChangeSlide({
  boardElement,
  boardKey: () => `${projectPath.value}:${activeWorkflowId(board.value)}`,
  tickets: () => board.value.tickets,
  isDragging: () => draggedTicketId.value !== null
})

const {
  draggedTicketId,
  isCarriedBehind,
  startTicketDrag,
  ticketDrop,
  endTicketDrag,
  trackTicketDrop,
  leaveTicketDrop,
  dropOnLane,
  moveTicketByKeyboard
} = useTicketDrag({
  boardElement,
  selectedTicketIds: () => props.selectedTicketIds,
  visibleTickets: () => props.visibleTickets,
  ticketsInLane: (laneId) => props.ticketsInLane(laneId),
  dropTickets: (ticketIds, laneId, anchor) => store.dropTickets(projectPath.value, ticketIds, laneId, anchor),
  finishMotion,
  releaseCards
})

const openLaneMenu = (laneId: string, event: MouseEvent) => {
  const point = laneMenuPoint(event)
  if (!point) return
  event.preventDefault()
  emit('laneMenu', point, laneId)
}

const handleHeadingKey = (lane: SwimLane, event: KeyboardEvent) => {
  const fromHeadingItself = event.target === event.currentTarget
  if (!fromHeadingItself || !isContextMenuKey(event)) return void moveLaneByKeyboard(lane, event)
  event.preventDefault()
  emit('laneMenu', keyboardMenuPoint(event.currentTarget as Element), lane.id)
}

const startAutoRun = (lane: SwimLane) => {
  if (!props.autoRunPlan(lane).blockedReason) emit('autoRun', lane)
}

const orchestratorScriptTooltip = (lane: SwimLane, terminalLabel: string) => {
  const scriptName = scriptFileName(laneScriptPath(lane, 'orchestrator')) || 'no script yet'
  const place = autoRunStartsHeadless(lane, autoRunDefaults.value) ? 'headless' : `in ${terminalLabel}`
  return `Auto Run — runs the orchestrator script ${place}, running ${scriptName}`
}

const autoRunTooltip = (lane: SwimLane) => {
  const plan = props.autoRunPlan(lane)
  if (plan.blockedReason) return plan.blockedReason
  const ticketScriptName = scriptFileName(laneScriptPath(lane, 'agent')) || 'no script yet'
  const agentName = plan.tickets === 'script' ? ticketScriptName : autoRunAgent(lane).name
  const ticketCount = props.autoRunTicketCount(lane)
  const terminalLabel = autoRunTerminal(lane).label
  if (plan.tickets === 'none' && plan.orchestrator === 'script') return orchestratorScriptTooltip(lane, terminalLabel)
  if (plan.tickets === 'none') return orchestratorOnlyRunTooltip(lane, autoRunDefaults.value, agents.value, terminalLabel)
  if (autoRunStartsHeadless(lane, autoRunDefaults.value)) return `Auto Run ${ticketCount} — headless, running ${agentName}`
  return `Auto Run ${ticketCount} — one ${terminalLabel} tab per ticket, running ${agentName}`
}

const autoRunLabel = (lane: SwimLane) => {
  const plan = props.autoRunPlan(lane)
  if (plan.blockedReason) return `Auto Run in ${lane.name}`
  if (plan.tickets !== 'none') return `Auto Run ${props.autoRunTicketCount(lane)} in ${lane.name}`
  return plan.orchestrator === 'script' ? `Run ${lane.name} orchestrator script` : `Start ${lane.name} orchestrator`
}

const {
  shown: addZoneShown,
  show: showAddZone,
  hideNow: hideAddZoneNow,
  hideLater: hideAddZoneLater
} = useLingeringReveal()

const readyLaneNameByTicketId = computed(() => {
  const names = new Map<string, string>()
  for (const ticket of board.value.tickets) {
    const targetLaneId = isReadyToMove(ticket, board.value)
    if (targetLaneId) names.set(ticket.id, laneName(targetLaneId))
  }
  return names
})

// A re-running ticket shows the running dot, not its old result, so the lane
// count leaves it out too.
const showsUnseenResult = (ticket: Ticket) =>
  !store.agentRunning[ticket.id] && !isWaitingToStart(store, ticket) && hasUnseenAgentResult(ticket)
const unseenCountByLaneId = computed(() => {
  const counts = new Map<string, number>()
  for (const lane of props.visibleLanes) counts.set(lane.id, props.ticketsInLane(lane.id).filter(showsUnseenResult).length)
  return counts
})
const unseenAgentResultCount = (laneId: string) => unseenCountByLaneId.value.get(laneId) ?? 0

const { sortedProposals, dismissedKeys } = usePromptProposals({ projectPath, board, preferences })
const savedPromptOf = (lane: SwimLane, kind: LaneMarkdownKind) =>
  kind === 'agent' ? (lane.agentPrompt ?? '') : laneOrchestratorPrompt(lane, appDefaultOrchestratorPromptFor(lane))
const hasWaitingPromptChange = (lane: SwimLane) =>
  sortedProposals.value.proposals.some(
    (proposal) =>
      proposal.laneId === lane.id && isProposalWaiting(proposal, savedPromptOf(lane, proposal.kind), dismissedKeys.value)
  )
const laneIdsWithPromptChange = computed(
  () => new Set(props.visibleLanes.filter(hasWaitingPromptChange).map((lane) => lane.id))
)
const settingsTooltip = (lane: SwimLane) =>
  laneIdsWithPromptChange.value.has(lane.id) ? 'Lane settings: a prompt change is waiting' : 'Lane settings'
const settingsLabel = (lane: SwimLane) =>
  `Lane settings for ${lane.name}${laneIdsWithPromptChange.value.has(lane.id) ? ', a prompt change is waiting' : ''}`

// Claimed first in BoardView's Escape order: an unhandled Escape leaves the board.
defineExpose({
  focusOpenTab: (laneId: string) => {
    const openTabButton = boardElement.value?.querySelector<HTMLElement>(`${laneSelector(laneId)} .lane-open-tab-button`)
    openTabButton?.focus()
    return Boolean(openTabButton)
  },
  focusLaneSettings: (laneId: string) =>
    boardElement.value?.querySelector<HTMLElement>(`${laneSelector(laneId)} .lane-settings-button`)?.focus(),
  cancelDragOnEscape: () => {
    if (!laneDrag.value?.active) return false
    cancelLaneDrag()
    return true
  }
})
</script>

<template>
  <section
    ref="boardElement"
    class="board"
    :class="{
      'board-lane-dragging': laneDrag?.active,
      'board-lane-resizing': laneResize,
      'board-ticket-dragging': draggedTicketId
    }"
    aria-label="Swim lanes"
  >
    <div
      v-if="laneDrag?.active && laneDrag.indicator"
      class="lane-drop-indicator"
      :class="`lane-drop-indicator-${laneDrag.indicator.orientation}`"
      :style="dropIndicatorStyle(laneDrag.indicator)"
      aria-hidden="true"
    />
    <div
      v-for="column in visibleColumns"
      :key="column[0].id"
      class="lane-column"
      :style="{ '--lane-width': `${laneWidth(column[0].id)}px` }"
    >
      <section
        v-for="(lane, laneIndex) in column"
        :key="lane.id"
        class="lane"
        :data-lane-id="lane.id"
        :class="{
          'lane-unassigned': lane.id === UNASSIGNED_LANE_ID,
          'lane-no-workflow': lane.id === NO_WORKFLOW_LANE_ID,
          'lane-dragging': laneDrag?.active && laneDrag.laneId === lane.id
        }"
        :style="[laneHeightStyle(lane.id, column), laneDragStyle(lane.id)]"
        @dragover.prevent="trackTicketDrop(lane.id, $event)"
        @dragleave="leaveTicketDrop(lane.id, $event)"
        @drop.prevent="dropOnLane(lane.id, $event)"
        @dblclick.self="emit('newTicket', lane.id)"
        @contextmenu="openLaneMenu(lane.id, $event)"
      >
        <div
          v-if="ticketDrop?.laneId === lane.id"
          class="ticket-drop-indicator"
          :style="{ top: `${ticketDrop.indicatorTop}px` }"
          aria-hidden="true"
        />
        <header
          class="lane-heading"
          :class="{ 'lane-heading-movable': laneCanMove(lane.id) }"
          :tabindex="laneCanMove(lane.id) ? 0 : undefined"
          :aria-keyshortcuts="laneKeyShortcuts(lane.id, column)"
          @dblclick="startTicketDraftFromHeading(lane.id)"
          @pointerdown="startLaneDrag(lane, $event)"
          @pointermove="trackLaneDrag"
          @pointerup="endLaneDrag"
          @pointercancel="cancelLaneDrag"
          @lostpointercapture="cancelLaneDrag"
          @keydown="handleHeadingKey(lane, $event)"
        >
          <h2 @mouseenter="titleOnlyWhenTruncated($event, lane.name)">{{ lane.name }}</h2>
          <span class="lane-count">{{ ticketsInLane(lane.id).length }}</span>
          <span
            v-if="lane.id !== NO_WORKFLOW_LANE_ID && unseenAgentResultCount(lane.id) > 0"
            class="lane-unseen-count"
            role="img"
            :aria-label="`${unseenAgentResultCount(lane.id)} unseen agent results`"
            title="Agent results you haven't opened yet"
          >{{ unseenAgentResultCount(lane.id) }}</span>
          <button
            v-if="showsOpenTab"
            class="icon-button lane-open-tab-button"
            title="See and jump to this lane's running agent tabs"
            :aria-label="`Active sessions in ${lane.name}`"
            @click="emit('openTab', lane.id)"
            @dblclick.stop
          >
            <span class="open-tab-glyph" aria-hidden="true">&gt;_</span>
          </button>
          <button
            v-if="lane.id !== NO_WORKFLOW_LANE_ID"
            class="icon-button auto-run-button"
            :title="autoRunTooltip(lane)"
            :aria-label="autoRunLabel(lane)"
            :aria-disabled="Boolean(autoRunPlan(lane).blockedReason)"
            @click="startAutoRun(lane)"
            @dblclick.stop
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M3 5.5v13a1 1 0 0 0 1.55.83L13 13.2V18.5a1 1 0 0 0 1.55.83l9-6.5a1 1 0 0 0 0-1.66l-9-6.5A1 1 0 0 0 13 5.5v5.3L4.55 4.67A1 1 0 0 0 3 5.5z" />
            </svg>
          </button>
          <button
            v-if="lane.id !== NO_WORKFLOW_LANE_ID"
            class="icon-button lane-settings-button"
            :title="settingsTooltip(lane)"
            :aria-label="settingsLabel(lane)"
            @click="emit('openLane', lane.id)"
            @dblclick.stop
          >
            ⚙
            <svg
              v-if="laneIdsWithPromptChange.has(lane.id)"
              class="lane-prompt-marker"
              viewBox="0 0 14 14"
              fill="none"
              stroke="currentColor"
              stroke-width="1.75"
              aria-hidden="true"
            >
              <path d="M7 2v6M4 5h6M4 11h6" />
            </svg>
          </button>
        </header>
        <LaneReleaseButton v-if="lane.id === RELEASE_LANE_ID" :project-path="projectPath" @open="emit('release')" />

        <LaneCardList
          v-slot="{ ticket }"
          :tickets="ticketsInLane(lane.id)"
          :render-all="pageFindActive"
          :keep-mounted-id="draggedTicketId"
          @dblclick.self="emit('newTicket', lane.id)"
        >
          <TicketCard
            :ticket="ticket"
            :card-fields="preferences.cardFields"
            :selected="selectedTicketIds.has(ticket.id)"
            :carried="isCarriedBehind(ticket.id)"
            :agent-running="Boolean(store.agentRunning[ticket.id])"
            :full-auto="isFullAuto(ticket, lane)"
            :overriding-lane-name="!isInNoWorkflow(ticket) && laneOverridesFullAuto(ticket, lane) ? lane.name : undefined"
            :ready-lane-name="readyLaneNameByTicketId.get(ticket.id)"
            :assignee-name="assigneeName(ticket.assigneeId)"
            :launching="isLaunching(ticket)"
            :launch-problem="launchProblemOf(ticket)"
            :wait="waitOf(ticket)"
            @start-agent="startLaneAgent"
            @leave-queue="leaveStartQueue(ticket)"
            @open="emit('openTicket', $event)"
            @toggle-select="emit('toggleSelected', $event)"
            @select-range="emit('selectRange', lane.id, $event)"
            @drag-start="startTicketDrag"
            @drag-end="endTicketDrag"
            @move="moveTicketByKeyboard(ticket, $event)"
            @context-menu="(point, ticketId) => emit('ticketMenu', point, ticketId)"
          />
        </LaneCardList>

        <div
          class="lane-resize-handle"
          role="separator"
          aria-orientation="vertical"
          :aria-label="`Resize ${lane.name}`"
          @pointerdown.prevent="startLaneResize(lane, $event)"
          @pointermove="trackLaneResize"
          @pointerup="endLaneResize"
          @pointercancel="endLaneResize"
        />
        <LaneHeightResizeHandle
          v-for="lowerLane in column.slice(laneIndex + 1, laneIndex + 2)"
          :key="lowerLane.id"
          :upper-lane-name="lane.name"
          :lower-lane-name="lowerLane.name"
          @pointerdown.prevent="startLaneHeightDrag(lane.id, lowerLane.id, $event)"
          @pointermove="trackLaneHeightDrag"
          @pointerup="endLaneHeightResize"
          @pointercancel="endLaneHeightResize"
          @dblclick="evenOutLaneHeights(lane.id, lowerLane.id)"
          @keydown="resizeLaneHeightByKey(lane.id, lowerLane.id, $event)"
          @keyup="endLaneHeightKeyResize"
          @blur="endLaneHeightResize"
        />
      </section>
    </div>

    <!-- Kept (inert) during a lane drag: removing its box would re-center
         every lane under "safe center" the moment the drag starts.
         Unmounting under the pointer fires no mouseleave → reset on unmount. -->
    <div
      v-if="!lanesNarrowed"
      class="lane-add-zone"
      :class="{ shown: addZoneShown }"
      :inert="laneDrag?.active"
      :style="{ width: `${DEFAULT_LANE_WIDTH}px` }"
      @mouseenter="showAddZone"
      @mouseleave="hideAddZoneLater"
      @vue:before-unmount="hideAddZoneNow"
    >
      <button
        class="lane-add-button"
        aria-label="Add swim lane"
        title="Add swim lane"
        v-bind="lockedControl(activeWorkflowLockedReason)"
        @click="emit('newLane')"
      >
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 4v16M4 12h16"/></svg>
      </button>
    </div>
  </section>
</template>
