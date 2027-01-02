<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import WorkflowPicker from '@/components/WorkflowPicker.vue'
import {
  activeWorkflowTickets,
  getUnassignedLane,
  GITHUB_IMPORT_LANE_ID,
  UNASSIGNED_LANE_ID,
  type BoardFilterControl,
  type SwimLane
} from '@/shared/projectTypes'
import { BOARD_FILTER_CONTROLS, toggleFilterControl, toggleLaneFilterChip } from '@/shared/preferences'
import { useBoardContext, type BoardViewMode } from './boardContext'
import { isContextMenuKey, keyboardMenuPoint } from './contextMenuTrigger'
import FloatingMenu from './FloatingMenu.vue'
import { hideThenFocusNeighbour, type MenuPoint } from './useFloatingMenu'

type FilterMenuTarget = { header: string; itemLabel: string; hide: () => unknown }
type FilterMenuEntry = [key: string, target: FilterMenuTarget]

const MENU_CONTROLS: BoardFilterControl[] = ['query', 'lanes', 'mine']

const props = defineProps<{
  shownLanes: SwimLane[]
  activeFilterLaneIds: string[]
  laneFilterNarrows: boolean
  visibleTicketCount: number
  filtersActive: boolean
  boardView: BoardViewMode
  contextMenuBlocked?: boolean
}>()
const emit = defineEmits<{ clear: []; switchView: [view: BoardViewMode]; openWorkflows: []; openTrash: []; contextMenu: []; filterControlHidden: [control: BoardFilterControl] }>()
const query = defineModel<string>('query', { required: true })
const onlyMine = defineModel<boolean>('onlyMine', { required: true })
const filterLaneIds = defineModel<string[]>('filterLaneIds', { required: true })

const {
  board,
  optionalChipLanes,
  preferences,
  savePreferences,
  projectPath,
  laneIsHidden,
  toggleLaneVisibility,
  showsFilterControl,
  laneTicketTotal
} = useBoardContext()

const activeWorkflowTicketTotal = computed(() => activeWorkflowTickets(board.value).length)
const filterQueryInput = ref<HTMLInputElement | null>(null)
const trashButton = ref<HTMLButtonElement | null>(null)
const laneFilterMenuOpen = ref(false)

const githubImportLane = computed(
  () => board.value.lanes.find((lane) => lane.id === GITHUB_IMPORT_LANE_ID) ?? null
)
const builtInChipLanes = computed(() =>
  [getUnassignedLane(board.value), githubImportLane.value].filter((lane): lane is SwimLane => Boolean(lane))
)

const columnToggleControl = (laneId: string): BoardFilterControl =>
  laneId === UNASSIGNED_LANE_ID ? 'noStatus' : 'githubIssues'

const shownBuiltInChipLanes = computed(() =>
  builtInChipLanes.value.filter((lane) => showsFilterControl(columnToggleControl(lane.id)))
)
const pickedChipLanes = computed(() =>
  optionalChipLanes.value.filter((lane) => preferences.value.laneFilterChipIds.includes(lane.id))
)
const shownChipLanes = computed(() => [...shownBuiltInChipLanes.value, ...pickedChipLanes.value])

const controlLabel = (control: BoardFilterControl) =>
  BOARD_FILTER_CONTROLS.find((entry) => entry.id === control)?.label ?? control
const chipKey = (laneId: string) => `chip:${laneId}`
const isBuiltInChip = (laneId: string) => builtInChipLanes.value.some((lane) => lane.id === laneId)

const hideControl = (control: BoardFilterControl) => {
  emit('filterControlHidden', control)
  return savePreferences((current) =>
    current.hiddenFilterControls.includes(control) ? current : toggleFilterControl(current, control)
  )
}

const hidePickedChip = (laneId: string) =>
  savePreferences((current) =>
    current.laneFilterChipIds.includes(laneId) ? toggleLaneFilterChip(current, laneId) : current
  )

const hideChip = (laneId: string) =>
  isBuiltInChip(laneId) ? hideControl(columnToggleControl(laneId)) : hidePickedChip(laneId)

const controlMenuEntry = (control: BoardFilterControl): FilterMenuEntry => [
  control,
  {
    header: controlLabel(control),
    itemLabel: `Hide ${controlLabel(control)}`,
    hide: () => hideControl(control)
  }
]

const chipMenuEntry = (lane: SwimLane): FilterMenuEntry => [
  chipKey(lane.id),
  {
    header: lane.name,
    itemLabel: `Hide ${lane.name} chip`,
    hide: () => hideChip(lane.id)
  }
]

const filterMenuTargets = computed(
  () =>
    new Map([
      ...MENU_CONTROLS.filter(showsFilterControl).map(controlMenuEntry),
      ...shownChipLanes.value.map(chipMenuEntry)
    ])
)

const contextMenu = ref<{ key: string; position: MenuPoint } | null>(null)
const contextMenuTarget = computed(() => (contextMenu.value ? filterMenuTargets.value.get(contextMenu.value.key) : undefined))

watch(contextMenuTarget, (target) => {
  if (!target) contextMenu.value = null
})

const openContextMenu = (key: string, position: MenuPoint) => {
  if (props.contextMenuBlocked) return
  laneFilterMenuOpen.value = false
  contextMenu.value = { key, position }
  emit('contextMenu')
}

const contextMenuTrigger = (key: string) => ({
  'data-filter-key': key,
  onContextmenu: (event: MouseEvent) => {
    event.preventDefault()
    openContextMenu(key, { x: event.clientX, y: event.clientY })
  },
  onKeydown: (event: KeyboardEvent) => {
    if (!isContextMenuKey(event)) return
    event.preventDefault()
    openContextMenu(key, keyboardMenuPoint(event.currentTarget as Element))
  }
})

const filterBar = ref<HTMLElement | null>(null)
const filterControls = () => [...(filterBar.value?.querySelectorAll<HTMLElement>('[data-filter-key]') ?? [])]
const isFilterControl = (key: string) => (control: HTMLElement) => control.dataset.filterKey === key

const hideContextMenuTarget = () => {
  const menu = contextMenu.value
  const target = contextMenuTarget.value
  contextMenu.value = null
  if (!menu || !target) return
  void hideThenFocusNeighbour(filterControls, isFilterControl(menu.key), target.hide)
}

const closeContextMenuToTrigger = () => {
  const menu = contextMenu.value
  contextMenu.value = null
  if (menu) filterControls().find(isFilterControl(menu.key))?.focus()
}

const laneFilterLabel = computed(() => {
  const pickedIds = props.activeFilterLaneIds
  if (!props.laneFilterNarrows) return 'All swim lanes'
  if (pickedIds.length > 1) return `${pickedIds.length} lanes`
  return props.shownLanes.find((lane) => lane.id === pickedIds[0])?.name
})

const toggleLaneFilter = (laneId: string) => {
  const pickedIds = props.activeFilterLaneIds
  filterLaneIds.value = pickedIds.includes(laneId)
    ? pickedIds.filter((pickedId) => pickedId !== laneId)
    : [...pickedIds, laneId]
}

// The view stays mounted across boards; an open menu would carry over to the next board.
watch(projectPath, () => {
  laneFilterMenuOpen.value = false
  contextMenu.value = null
})
watch(
  () => showsFilterControl('lanes'),
  (shown) => {
    if (!shown) laneFilterMenuOpen.value = false
  }
)

const laneFilterMenuRef = ref<HTMLElement | null>(null)
const closeLaneFilterMenuOnOutsideClick = (event: PointerEvent) => {
  if (laneFilterMenuRef.value?.contains(event.target as Node)) return
  laneFilterMenuOpen.value = false
}
// Tabbing away closes it. A null target (mousedown on a label's text, window
// blur) is left to the pointerdown handler, or it would close mid-click.
const closeLaneFilterMenuOnFocusOut = (event: FocusEvent) => {
  const focusTarget = event.relatedTarget as Node | null
  if (!focusTarget || laneFilterMenuRef.value?.contains(focusTarget)) return
  laneFilterMenuOpen.value = false
}

onMounted(() => window.addEventListener('pointerdown', closeLaneFilterMenuOnOutsideClick))
onBeforeUnmount(() => window.removeEventListener('pointerdown', closeLaneFilterMenuOnOutsideClick))

// BoardView's single Escape handler calls these at their place in its order.
defineExpose({
  focus: () => {
    filterQueryInput.value?.focus()
    filterQueryInput.value?.select()
  },
  focusTrash: () => trashButton.value?.focus(),
  contextMenuOpen: () => Boolean(contextMenu.value),
  closeContextMenu: () => {
    contextMenu.value = null
  },
  closeMenuOnEscape: () => {
    if (contextMenu.value) {
      closeContextMenuToTrigger()
      return true
    }
    if (!laneFilterMenuOpen.value) return false
    laneFilterMenuOpen.value = false
    return true
  },
  blurInputOnEscape: (target: EventTarget | null) => {
    if (target !== filterQueryInput.value) return false
    filterQueryInput.value?.blur()
    return true
  }
})
</script>

<template>
  <section ref="filterBar" class="board-filters">
    <WorkflowPicker :key="projectPath" :project-path="projectPath" @manage="emit('openWorkflows')" />
    <input
      v-if="showsFilterControl('query')"
      ref="filterQueryInput"
      v-bind="contextMenuTrigger('query')"
      v-model="query"
      type="search"
      class="filter-query"
      aria-keyshortcuts="Meta+Shift+F Control+Shift+F"
      :class="{ active: query }"
      placeholder="Filter tickets…"
    />
    <div v-if="showsFilterControl('lanes')" ref="laneFilterMenuRef" class="filter-menu" @focusout="closeLaneFilterMenuOnFocusOut">
      <button
        type="button"
        class="filter-trigger"
        v-bind="contextMenuTrigger('lanes')"
        :class="{ active: laneFilterNarrows }"
        aria-haspopup="true"
        :aria-expanded="laneFilterMenuOpen"
        @click="laneFilterMenuOpen = !laneFilterMenuOpen"
      >
        {{ laneFilterLabel }}
      </button>
      <div v-if="laneFilterMenuOpen" class="filter-popover" role="group" aria-label="Swim lanes shown">
        <label v-for="lane in shownLanes" :key="lane.id">
          <input
            type="checkbox"
            :checked="activeFilterLaneIds.includes(lane.id)"
            @change="toggleLaneFilter(lane.id)"
          />
          <span>{{ lane.name }}</span>
        </label>
      </div>
    </div>
    <button
      v-if="showsFilterControl('mine')"
      v-bind="contextMenuTrigger('mine')"
      class="secondary"
      :class="{ active: onlyMine }"
      title="Show only tickets assigned to me"
      @click="onlyMine = !onlyMine"
    >
      Assigned to me
    </button>
    <button
      v-for="lane in shownChipLanes"
      :key="lane.id"
      v-bind="contextMenuTrigger(chipKey(lane.id))"
      class="secondary"
      :class="{ active: !laneIsHidden(lane.id) }"
      :title="`${laneIsHidden(lane.id) ? 'Show' : 'Hide'} the ${lane.name} column`"
      @click="toggleLaneVisibility(lane.id)"
    >
      <span class="lane-chip-name">{{ lane.name }}</span> ({{ laneTicketTotal(lane.id) }})
    </button>
    <span class="filter-count">{{ visibleTicketCount }} of {{ activeWorkflowTicketTotal }}</span>
    <button v-if="filtersActive" class="secondary" @click="emit('clear')">Clear</button>
    <div class="board-filters-end">
      <button ref="trashButton" type="button" class="secondary board-trash" title="See and restore deleted tickets" @click="emit('openTrash')">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2M19 6l-1 14a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1L5 6M10 11v6M14 11v6"/></svg>
        Trash
      </button>
      <div class="board-view-switch" role="group" aria-label="Ticket view" :class="`is-${boardView}`">
        <span class="view-switch-slider" aria-hidden="true" />
        <button title="Graph view" aria-label="Graph view" :aria-pressed="boardView === 'graph'" @click="emit('switchView', 'graph')">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M6 7L17 12L6 18"/><circle cx="5" cy="6" r="3"/><circle cx="19" cy="12" r="3"/><circle cx="5" cy="19" r="3"/></svg>
        </button>
        <button title="Swimlane view" aria-label="Swimlane view" :aria-pressed="boardView === 'lanes'" @click="emit('switchView', 'lanes')">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 6h18M3 12h18M3 18h18"/></svg>
        </button>
        <button title="Launch queue" aria-label="Launch queue" :aria-pressed="boardView === 'queue'" @click="emit('switchView', 'queue')">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M3 12h7M3 18h7"/><path d="M14.5 11v8l6.5-4z" fill="currentColor"/></svg>
        </button>
      </div>
    </div>
    <FloatingMenu
      v-if="contextMenu && contextMenuTarget"
      :key="`${contextMenu.key}:${contextMenu.position.x}:${contextMenu.position.y}`"
      :header="contextMenuTarget.header"
      :position="contextMenu.position"
      @close="contextMenu = null"
    >
      <button type="button" role="menuitem" class="theme-option" :title="contextMenuTarget.itemLabel" @click="hideContextMenuTarget">
        <span class="theme-name">{{ contextMenuTarget.itemLabel }}</span>
      </button>
    </FloatingMenu>
  </section>
</template>
