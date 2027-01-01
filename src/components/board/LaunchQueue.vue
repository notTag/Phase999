<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { phase999Api } from '@/services/phase999Api'
import { errorMessage } from '@/shared/errorMessage'
import { boardLaneById, type Ticket } from '@/shared/projectTypes'
import { inStartOrder, startQueueSummary, type PlacedStart, type StartQueueList } from '@/shared/startQueue'
import { useBoardContext } from './boardContext'

interface QueueRow extends PlacedStart {
  ticket?: Ticket
  ticketLabel: string
  laneName: string
  projectName: string
  isOpenable: boolean
}

const REFRESH_INTERVAL_MS = 1_000
const UNKNOWN_LANE_NAME = 'Unknown lane'
const TICKET_NOT_FOUND = 'Ticket not found'

const emit = defineEmits<{ openTicket: [ticketId: string] }>()
const { store, projectPath } = useBoardContext()

const queue = ref<StartQueueList>()
const hasLoadFailed = ref(false)
const leavingStartIds = ref(new Set<number>())
const heading = ref<HTMLElement | null>(null)
const list = ref<HTMLElement | null>(null)

const findTicket = (ticketId: string) => {
  for (const [ticketProjectPath, board] of Object.entries(store.state.boards ?? {})) {
    const ticket = board.tickets.find(({ id }) => id === ticketId)
    if (ticket) return { ticket, ticketProjectPath, board }
  }
  return undefined
}

const rowOf = (start: PlacedStart): QueueRow => {
  const found = findTicket(start.ticketId)
  if (!found) return { ...start, ticketLabel: TICKET_NOT_FOUND, laneName: UNKNOWN_LANE_NAME, projectName: '', isOpenable: false }
  const { ticket, ticketProjectPath, board } = found
  return {
    ...start,
    ticket,
    ticketLabel: `#${ticket.number} ${ticket.title}`,
    laneName: boardLaneById(board, start.laneId)?.name ?? UNKNOWN_LANE_NAME,
    projectName: store.projectName(ticketProjectPath),
    isOpenable: ticketProjectPath === projectPath.value
  }
}

const rows = computed(() => inStartOrder(queue.value?.starts ?? []).map(rowOf))
const summary = computed(() => queue.value && startQueueSummary(queue.value))

const leaveButtons = () => [...(list.value?.querySelectorAll<HTMLElement>('.launch-queue-leave') ?? [])]
const startIdOf = (button: HTMLElement) => button.dataset.startId

const showKeepingFocus = async (nextQueue: StartQueueList) => {
  const startIds = leaveButtons().map(startIdOf)
  const focusedIndex = leaveButtons().findIndex((button) => button === document.activeElement)
  queue.value = nextQueue
  if (focusedIndex < 0) return
  await nextTick()
  const idsByPreference = [...startIds.slice(focusedIndex), ...startIds.slice(0, focusedIndex).reverse()]
  const remainingButtons = new Map(leaveButtons().map((button) => [startIdOf(button), button]))
  const nearestId = idsByPreference.find((startId) => remainingButtons.has(startId))
  const focusTarget = remainingButtons.get(nearestId) ?? heading.value
  focusTarget?.focus()
}

let isUnmounted = false
let requestUnderWay: Promise<void> | undefined

const requestQueue = async () => {
  try {
    const nextQueue = await phase999Api.listStartQueue()
    if (isUnmounted) return
    hasLoadFailed.value = false
    await showKeepingFocus(nextQueue)
  } catch {
    hasLoadFailed.value = true
  }
}

const refreshQueue = () => {
  requestUnderWay ??= requestQueue().finally(() => {
    requestUnderWay = undefined
  })
  return requestUnderWay
}

const refreshAfterChange = async () => {
  await requestUnderWay
  await refreshQueue()
}

const leaveQueue = async ({ id, laneId, ticket }: QueueRow) => {
  if (!ticket || leavingStartIds.value.has(id)) return
  leavingStartIds.value.add(id)
  try {
    await store.leaveStartQueue({ ...ticket, laneId })
  } catch (error) {
    store.error = errorMessage(error)
  }
  await refreshAfterChange()
  leavingStartIds.value.delete(id)
}

const leaveOnSingleClick = (event: MouseEvent, row: QueueRow) => {
  const isRepeatedClick = event.detail > 1
  if (!isRepeatedClick) void leaveQueue(row)
}

const ignoreHeldKey = (event: KeyboardEvent) => {
  if (event.repeat) event.preventDefault()
}

let refreshTimer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  void refreshQueue()
  refreshTimer = setInterval(() => void refreshQueue(), REFRESH_INTERVAL_MS)
})
onBeforeUnmount(() => {
  isUnmounted = true
  clearInterval(refreshTimer)
})
</script>

<template>
  <section class="launch-queue" aria-labelledby="launch-queue-title">
    <div class="launch-queue-heading">
      <h2 id="launch-queue-title" ref="heading" tabindex="-1">Launch queue</h2>
      <p v-if="summary" class="launch-queue-summary">{{ summary }}</p>
      <p v-if="hasLoadFailed" class="launch-queue-error" role="status">Couldn't load the launch queue. Trying again.</p>
    </div>
    <ul v-if="rows.length > 0" ref="list" class="launch-queue-list">
      <li
        v-for="row in rows"
        :key="row.id"
        class="launch-queue-row"
        :class="{ 'is-starting': row.isStarting, 'is-openable': row.isOpenable }"
      >
        <span class="launch-queue-place" :aria-hidden="row.isStarting || undefined">{{ row.placeInLine ?? '▶\uFE0E' }}</span>
        <span class="launch-queue-state">{{ row.isStarting ? 'Starting' : 'Waiting' }}</span>
        <button
          v-if="row.isOpenable"
          type="button"
          class="launch-queue-ticket"
          :title="row.ticketLabel"
          @click="emit('openTicket', row.ticketId)"
        >
          {{ row.ticketLabel }}
        </button>
        <span v-else class="launch-queue-ticket" :title="row.ticketLabel">{{ row.ticketLabel }}</span>
        <span class="launch-queue-lane" :title="row.laneName">{{ row.laneName }}</span>
        <span class="launch-queue-project" :title="row.projectName">{{ row.projectName }}</span>
        <button
          v-if="row.ticket && !row.isStarting"
          type="button"
          class="launch-queue-leave"
          title="Take this ticket out of the start queue"
          :aria-label="`Don't start #${row.ticket.number}`"
          :aria-disabled="leavingStartIds.has(row.id) || undefined"
          :data-start-id="row.id"
          @keydown.enter="ignoreHeldKey"
          @click="leaveOnSingleClick($event, row)"
        >
          Don't start
        </button>
      </li>
    </ul>
    <div v-else-if="queue">
      <p><strong>No tickets are waiting to start.</strong></p>
      <p>Starts over the limit of {{ queue.limit }} wait here for their turn.</p>
    </div>
  </section>
</template>
