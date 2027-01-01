<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import {
  agentRunBadge,
  checklistProgress,
  isScriptRun,
  isWebUrl,
  pullRequestLabel,
  pullRequestStatusLabel,
  worktreeFolderName,
  type AgentRunBadge,
  type Ticket,
  type TicketCardField
} from '@/shared/projectTypes'
import { isFailedLaunch } from '@/shared/launchProblem'
import { currentLaneElapsed, formatDuration } from '@/shared/laneTime'
import { useMachinesStore } from '@/stores/machines'
import { uiDemoValues } from '@/uiDemo'
import { isContextMenuKey, keyboardMenuPoint } from './board/contextMenuTrigger'
import { useLaneClock } from './board/laneClock'
import LaunchProblemBlock from './board/LaunchProblemBlock.vue'
import type { TicketLaunchProblem } from './board/useLaunchProblems'

interface TicketWait {
  label: string
  explanation: string
  held: boolean
}

const props = defineProps<{
  ticket: Ticket
  cardFields: TicketCardField[]
  selected: boolean
  carried: boolean
  agentRunning: boolean
  fullAuto: boolean
  overridingLaneName?: string
  readyLaneName?: string
  assigneeName: string
  launching?: boolean
  launchProblem?: TicketLaunchProblem
  wait?: TicketWait
}>()

const machines = useMachinesStore()
const worktreeTitle = computed(() => {
  const runMachine = props.ticket.agentRun?.host
  const worktreePath = props.ticket.worktreePath
  return runMachine ? `${worktreePath} · last run on ${machines.labelOf(runMachine)}` : worktreePath
})

const emit = defineEmits<{
  open: [ticketId: string]
  'toggle-select': [ticketId: string]
  'select-range': [ticketId: string]
  'drag-start': [event: DragEvent, ticketId: string]
  'drag-end': []
  move: [direction: 'up' | 'down']
  'start-agent': [ticketId: string]
  'leave-queue': []
  'context-menu': [point: { x: number; y: number }, ticketId: string]
}>()

const SELECT_HINT = [
  'Select (run / move)',
  '⌘-click a card to add or remove it',
  '⇧-click a card to select a range'
].join('\n')

const handleCardClick = (event: MouseEvent) => {
  if (event.shiftKey) emit('select-range', props.ticket.id)
  else if (event.metaKey) emit('toggle-select', props.ticket.id)
  else emit('open', props.ticket.id)
}

const handleCheckboxClick = async (event: MouseEvent) => {
  const checkbox = event.currentTarget as HTMLInputElement
  if (event.shiftKey) emit('select-range', props.ticket.id)
  else emit('toggle-select', props.ticket.id)
  await nextTick()
  checkbox.checked = props.selected
}

const openContextMenuAt = (x: number, y: number) => emit('context-menu', { x, y }, props.ticket.id)

const openContextMenuFromKeyboard = (card: HTMLElement) => {
  const { x, y } = keyboardMenuPoint(card)
  openContextMenuAt(x, y)
}

const ARROW_DIRECTIONS: Record<string, 'up' | 'down'> = { ArrowUp: 'up', ArrowDown: 'down' }

const handleCardKey = (event: KeyboardEvent) => {
  if (event.target !== event.currentTarget) return
  if (isContextMenuKey(event)) {
    event.preventDefault()
    openContextMenuFromKeyboard(event.currentTarget as HTMLElement)
    return
  }
  const direction = ARROW_DIRECTIONS[event.key]
  if (event.altKey && direction) {
    event.preventDefault()
    emit('move', direction)
    return
  }
  const opensCard = event.key === 'Enter' || event.key === ' '
  if (!opensCard) return
  event.preventDefault()
  emit('open', props.ticket.id)
}

const AGENT_BADGES: Record<AgentRunBadge, { className: string; label: string; glyph?: string }> = {
  running: { className: 'agent-status-running', label: 'Agent running' },
  succeeded: { className: 'agent-status-done', label: 'Agent succeeded', glyph: '✓' },
  failed: { className: 'agent-status-failed', label: 'Agent failed', glyph: '✕' },
  blocked: { className: 'agent-status-blocked', label: 'Blocked', glyph: '!' },
  interrupted: { className: 'agent-status-interrupted', label: 'Interrupted', glyph: '⏸' }
}

const cardElement = ref<HTMLElement | null>(null)

const agentBadge = computed(() => {
  if (props.launchProblem?.problem === 'waiting-to-start') return null
  const showsAsLaunchProblem = Boolean(props.launchProblem) || props.launching
  if (showsAsLaunchProblem && isFailedLaunch(props.ticket.agentRun)) return null
  const badge = agentRunBadge(props.ticket, props.agentRunning)
  if (!badge) return null
  const agentBadgeLook = AGENT_BADGES[badge]
  return isScriptRun(props.ticket.agentRun) ? { ...agentBadgeLook, label: `Script ${badge}` } : agentBadgeLook
})

const showsAgentGlow = computed(() => {
  const isRunning = agentBadge.value?.className === AGENT_BADGES.running.className
  return isRunning && uiDemoValues.activeSession === 'glow'
})

const checklist = computed(() => checklistProgress(props.ticket.checklist))

const showsField = (field: TicketCardField) => props.cardFields.includes(field)

const laneClock = useLaneClock()
const timeInLane = computed(() => {
  const elapsedMs = currentLaneElapsed(props.ticket.laneVisits ?? [], props.ticket.laneId, laneClock.value)
  return elapsedMs === undefined ? undefined : formatDuration(elapsedMs)
})
const showsLaneTime = computed(() => showsField('laneTime') && timeInLane.value !== undefined)
</script>

<template>
  <article
    ref="cardElement"
    class="ticket"
    :data-ticket-id="ticket.id"
    :class="{ 'ticket-carried': carried, 'ticket-selected': selected, 'ticket-agent-glow': showsAgentGlow }"
    draggable="true"
    tabindex="0"
    aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown Shift+F10"
    @keydown="handleCardKey"
    @dragstart="emit('drag-start', $event, ticket.id)"
    @dragend="emit('drag-end')"
    @click="handleCardClick"
    @contextmenu.prevent="openContextMenuAt($event.clientX, $event.clientY)"
  >
    <input
      type="checkbox"
      class="ticket-select"
      :checked="selected"
      :aria-label="`Select #${ticket.number} (run / move)`"
      :title="SELECT_HINT"
      @click.stop="handleCheckboxClick"
    />
    <h3>
      <span
        v-if="agentBadge"
        :class="['agent-status', agentBadge.className]"
        role="img"
        :aria-label="agentBadge.label"
        :title="agentBadge.label"
      >{{ agentBadge.glyph }}</span>
      <span v-if="showsField('number')" class="ticket-number">#{{ ticket.number }}</span>
      {{ ticket.title }}
      <span
        v-if="fullAuto"
        class="full-auto-badge"
        title="Full auto: the next lane's agent starts when this one moves the ticket on"
      >auto</span>
      <span
        v-else-if="overridingLaneName !== undefined"
        class="full-auto-badge is-overridden"
        :title="`Full auto is on for this ticket, but ${overridingLaneName} has Full auto off. No agent starts here on its own, and the ticket waits here when the work is done.`"
      >auto · lane off</span>
      <span
        v-if="readyLaneName"
        class="full-auto-badge ready-badge"
        :title="`Finished in this lane. Ready to move to ${readyLaneName}`"
      >ready → {{ readyLaneName }}</span>
      <span
        v-if="wait"
        class="full-auto-badge waits-badge"
        :class="{ 'is-held': wait.held }"
        :title="wait.explanation"
      >{{ wait.label }}</span>
    </h3>
    <LaunchProblemBlock
      v-if="launchProblem"
      :ticket-number="ticket.number"
      :launch-problem="launchProblem"
      @start="emit('start-agent', ticket.id)"
      @leave-queue="emit('leave-queue')"
      @focus-lost="cardElement?.focus()"
    />
    <p v-if="showsField('description') && ticket.description" class="ticket-preview">
      {{ ticket.description }}
    </p>
    <p v-if="showsField('assignee') && ticket.assigneeId" class="ticket-assignee">
      {{ assigneeName }}
    </p>
    <ul v-if="showsField('labels') && ticket.labels?.length" class="ticket-labels">
      <li v-for="label in ticket.labels" :key="label">{{ label }}</li>
    </ul>
    <p
      v-if="
        (showsField('checklist') && ticket.checklist?.length) ||
        (showsField('branch') && ticket.branchName) ||
        (showsField('worktree') && ticket.worktreePath) ||
        (showsField('version') && ticket.version) ||
        (showsField('pullRequest') && isWebUrl(ticket.pullRequestUrl)) ||
        showsLaneTime
      "
      class="ticket-meta"
    >
      <span v-if="showsLaneTime" class="ticket-lane-time" title="Time in this lane">◷ {{ timeInLane }}</span>
      <span v-if="showsField('checklist') && ticket.checklist?.length">
        ☑ {{ checklist.done }}/{{ checklist.total }}
      </span>
      <span v-if="showsField('branch') && ticket.branchName" class="ticket-branch">
        ⑂ {{ ticket.branchName }}
      </span>
      <span
        v-if="showsField('worktree') && ticket.worktreePath"
        class="ticket-branch"
        :title="worktreeTitle"
      >
        ⌂ {{ worktreeFolderName(ticket.worktreePath) }}
      </span>
      <span v-if="showsField('version') && ticket.version" class="ticket-branch">v{{ ticket.version }}</span>
      <a
        v-if="showsField('pullRequest') && isWebUrl(ticket.pullRequestUrl)"
        :href="ticket.pullRequestUrl"
        target="_blank"
        draggable="false"
        @click.stop
      >
        <span
          v-if="ticket.pullRequestState"
          class="pull-request-dot"
          :data-state="ticket.pullRequestState"
          :title="pullRequestStatusLabel(ticket.pullRequestState)"
        ></span>
        {{ pullRequestLabel(ticket.pullRequestUrl) }} ↗
      </a>
    </p>
  </article>
</template>
