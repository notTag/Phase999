<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  DEFAULT_HOLD_LANE_ID,
  UNASSIGNED_LANE_ID,
  UNASSIGNED_LANE_NAME,
  effectiveHoldLaneId,
  isFinishedFor,
  isHeld,
  isWaiting,
  laneWithBaseId,
  waitChain,
  waitExplanation,
  waitRemovedNotice,
  type Ticket,
  type TicketPatch
} from '@/shared/projectTypes'
import { useBoardContext } from './boardContext'

const props = defineProps<{
  ticket: Ticket
  save: (patch: TicketPatch) => Promise<boolean>
}>()

const { store, board, laneName } = useBoardContext()

const saveError = ref<string | null>(null)
const laneIdPickedFirst = ref('')
watch(
  () => props.ticket.id,
  () => {
    saveError.value = null
    laneIdPickedFirst.value = ''
  }
)

const saveWait = async (patch: TicketPatch) => {
  saveError.value = null
  const saved = await props.save(patch)
  if (saved) return true
  saveError.value = store.error
  store.error = null
  return false
}

const waits = computed(() => isWaiting(props.ticket))
const defaultHoldLane = computed(() => laneWithBaseId(board.value.lanes, DEFAULT_HOLD_LANE_ID))
const holdLaneId = computed(() => laneIdPickedFirst.value || (effectiveHoldLaneId(props.ticket, board.value.lanes) ?? ''))
const pickableHoldLanes = computed(() =>
  board.value.lanes.filter((lane) => {
    const isDefault = lane.id === defaultHoldLane.value?.id
    return !isDefault && (!lane.closesTicket || lane.id === holdLaneId.value)
  })
)
const showsHoldLane = computed(() => waits.value || !defaultHoldLane.value)

const awaitedTickets = computed(() =>
  (props.ticket.waitsFor ?? []).map((number) => {
    const ticket = board.value.tickets.find((candidate) => candidate.number === number)
    return { number, label: ticket ? `#${number} ${ticket.title} · ${laneName(ticket.laneId)}` : `#${number}` }
  })
)

const isPickable = (candidate: Ticket) => {
  const isAlreadyAwaited = props.ticket.waitsFor?.includes(candidate.number)
  return candidate.id !== props.ticket.id && !isAlreadyAwaited && !isFinishedFor(candidate, props.ticket, board.value)
}
const waitsForThisTicket = (candidate: Ticket) =>
  isWaiting(candidate) && waitChain(board.value.tickets, candidate.number, props.ticket.number) !== undefined

const pickableTicketsByLane = computed(() => {
  const lanes = [{ id: UNASSIGNED_LANE_ID, name: UNASSIGNED_LANE_NAME }, ...board.value.lanes]
  const pickableTickets = board.value.tickets.filter(isPickable)
  return lanes
    .map(({ id, name }) => ({ id, name, tickets: pickableTickets.filter((ticket) => ticket.laneId === id) }))
    .filter(({ tickets }) => tickets.length > 0)
})

const addAwaitedTicket = async (select: HTMLSelectElement) => {
  const number = Number(select.value)
  select.value = ''
  if (!number) return
  const waitsFor = [...(props.ticket.waitsFor ?? []), number]
  const pickedLane = laneIdPickedFirst.value ? { holdLaneId: laneIdPickedFirst.value } : {}
  const saved = await saveWait({ waitsFor, ...pickedLane })
  if (saved) laneIdPickedFirst.value = ''
}

const removeAwaitedTicket = async (number: number) => {
  const { number: ticketNumber } = props.ticket
  const wasHeld = isHeld(props.ticket, board.value)
  const remaining = (props.ticket.waitsFor ?? []).filter((awaitedNumber) => awaitedNumber !== number)
  const waitsFor = remaining.length > 0 ? remaining : undefined
  const saved = await saveWait({ waitsFor })
  if (saved && wasHeld && !waitsFor) store.notice = waitRemovedNotice(ticketNumber)
}

const changeHoldLane = (laneId: string) => {
  if (waits.value) void saveWait({ holdLaneId: laneId === defaultHoldLane.value?.id ? undefined : laneId })
  else laneIdPickedFirst.value = laneId
}
</script>

<template>
  <p class="field-group-caption">When it starts</p>
  <section class="ticket-checklist ticket-waits">
    <label for="ticket-waits-for">Waits for</label>
    <ul v-if="awaitedTickets.length" aria-label="Waits for">
      <li v-for="awaited in awaitedTickets" :key="awaited.number">
        <span>{{ awaited.label }}</span>
        <button
          type="button"
          class="icon-button"
          title="Stop waiting for this ticket"
          :aria-label="`Stop waiting for #${awaited.number}`"
          @click="removeAwaitedTicket(awaited.number)"
        >
          ×
        </button>
      </li>
    </ul>
    <select
      id="ticket-waits-for"
      data-field="waits-for"
      :disabled="!holdLaneId"
      :aria-describedby="holdLaneId ? undefined : 'ticket-waits-needs-lane'"
      @change="addAwaitedTicket($event.target as HTMLSelectElement)"
    >
      <option value="">Add a ticket…</option>
      <optgroup v-for="lane in pickableTicketsByLane" :key="lane.id" :label="lane.name">
        <option
          v-for="candidate in lane.tickets"
          :key="candidate.id"
          :value="candidate.number"
          :disabled="waitsForThisTicket(candidate)"
        >
          #{{ candidate.number }} {{ candidate.title }}{{ waitsForThisTicket(candidate) ? ` (already waits for #${ticket.number})` : '' }}
        </option>
      </optgroup>
    </select>
    <span v-if="!holdLaneId" id="ticket-waits-needs-lane" class="field-hint">
      Pick a hold lane first. This board has no default one.
    </span>
    <span v-if="saveError" class="field-hint field-error" role="alert">{{ saveError }}</span>
  </section>
  <label v-if="showsHoldLane">
    Hold lane
    <select data-field="hold-lane" :value="holdLaneId" @change="changeHoldLane(($event.target as HTMLSelectElement).value)">
      <option v-if="defaultHoldLane" :value="defaultHoldLane.id">{{ defaultHoldLane.name }} (default)</option>
      <option v-else value="" disabled>Pick a lane</option>
      <option v-for="lane in pickableHoldLanes" :key="lane.id" :value="lane.id">{{ lane.name }}</option>
    </select>
    <span class="field-hint">No agent starts in this lane or a later one until the wait is over.</span>
  </label>
  <p v-if="waits" class="held-explanation">{{ waitExplanation(ticket, board) }}</p>
</template>
