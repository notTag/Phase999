<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { LAUNCH_RETRY_DELAYS_MS, type LaunchProblem } from '@/shared/launchProblem'
import { formatClockTime } from './boardFormat'
import type { TicketLaunchProblem } from './useLaunchProblems'

const props = defineProps<{
  ticketNumber: number
  launchProblem: TicketLaunchProblem
  laneName?: string
  detailed?: boolean
}>()
const emit = defineEmits<{ start: []; 'focus-lost': [] }>()

const PRESENTATIONS: Record<LaunchProblem, { label: string; glyph: string; glyphClass: string; action: string }> = {
  'launch-failed': { label: 'Launch failed', glyph: '✕', glyphClass: 'agent-status-failed', action: 'Retry' },
  'no-agent-started': { label: 'No agent started', glyph: '○', glyphClass: 'launch-problem-missed', action: 'Start' }
}
const presentation = computed(() => PRESENTATIONS[props.launchProblem.problem])

const reason = computed(() => {
  if (props.launchProblem.problem === 'launch-failed') return props.launchProblem.reason
  return props.detailed ? `This ticket is in ${props.laneName} with Full auto on, but no agent has started.` : undefined
})

const nextTry = computed(() => {
  const retry = props.launchProblem.retry
  if (!retry) return undefined
  const time = `Next try at ${formatClockTime(retry.retryAt)}`
  return props.detailed ? `${time} (retry ${retry.retryNumber} of ${LAUNCH_RETRY_DELAYS_MS.length})` : time
})

const actionButton = ref<HTMLButtonElement | null>(null)
onBeforeUnmount(() => {
  if (actionButton.value && actionButton.value === document.activeElement) emit('focus-lost')
})
</script>

<template>
  <div class="launch-problem">
    <div class="launch-problem-heading">
      <span class="launch-problem-label">
        <span class="agent-status" :class="presentation.glyphClass" aria-hidden="true">{{ presentation.glyph }}</span>{{ presentation.label }}
      </span>
      <button
        ref="actionButton"
        type="button"
        class="secondary"
        draggable="true"
        :aria-label="`${presentation.action} #${ticketNumber}`"
        title="Start this ticket's agent with the lane's Auto Run settings"
        @click.stop="emit('start')"
        @dragstart.prevent.stop
      >
        {{ presentation.action }}
      </button>
    </div>
    <p v-if="reason" class="launch-problem-reason" :title="detailed ? undefined : reason">{{ reason }}</p>
    <p v-if="nextTry" class="launch-problem-next">{{ nextTry }}</p>
  </div>
</template>
