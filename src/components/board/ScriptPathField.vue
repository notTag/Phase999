<script setup lang="ts">
import { computed } from 'vue'
import InfoTip from '@/components/InfoTip.vue'
import { lockedText } from '@/components/lockedAttributes'
import { isScriptPathRooted, type LaneSection } from '@/shared/projectTypes'

const props = defineProps<{ section: LaneSection; path: string; lockedReason?: string }>()
const emit = defineEmits<{ input: [event: Event]; change: [] }>()

const SHARED_VARIABLES = ['PHASE999_PROJECT_PATH', 'PHASE999_DATABASE_PATH (empty when the board is on a server)', 'PHASE999_LANE_ID', 'PHASE999_LANE_NAME']
const TICKET_VARIABLES = [
  'PHASE999_TICKET_ID',
  'PHASE999_TICKET_NUMBER',
  'PHASE999_TICKET_TITLE',
  'PHASE999_BRANCH',
  'PHASE999_WORKTREE_PATH',
  'PHASE999_NEXT_LANE_ID'
]

const FIELD_TEXT: Record<LaneSection, { hint: string; placeholder: string; tip: string; variables: string[] }> = {
  agent: {
    hint: "Runs on this Mac once per ticket, in the ticket's worktree or the project folder.",
    placeholder: '/Users/you/bin/ticket-script.sh',
    tip: 'An executable file on this Mac. Its #! line picks the interpreter. Exit code 0 counts as succeeded, any other as failed. The script moves its own ticket: neither result moves it.',
    variables: [...SHARED_VARIABLES, ...TICKET_VARIABLES]
  },
  orchestrator: {
    hint: 'Runs on this Mac once per launch, in the project folder.',
    placeholder: '/Users/you/bin/lane-script.sh',
    tip: 'An executable file on this Mac. Its #! line picks the interpreter. A launch does not start it again while it is still running. Scripts move tickets themselves: the app does not.',
    variables: [...SHARED_VARIABLES, 'PHASE999_TICKET_IDS (comma-separated)']
  }
}

const text = computed(() => FIELD_TEXT[props.section])
const tip = computed(() => [text.value.tip, '', 'Environment variables:', ...text.value.variables].join('\n'))
const fieldId = computed(() => `lane-${props.section}-script`)
const isBlank = computed(() => !props.path.trim())
const isInvalid = computed(() => !isBlank.value && !isScriptPathRooted(props.path))
const hint = computed(() => {
  if (isBlank.value) return "Auto Run won't start until you set a path."
  return isInvalid.value ? 'Must start with / or ~.' : text.value.hint
})
</script>

<template>
  <label :for="fieldId">
    <span class="label-with-tip">
      <span :id="`${fieldId}-label`">Script path</span>
      <InfoTip :text="tip" />
    </span>
    <input
      :id="fieldId"
      :aria-labelledby="`${fieldId}-label`"
      :aria-describedby="`${fieldId}-hint`"
      :aria-invalid="isInvalid"
      class="agent-file-path"
      :value="path"
      v-bind="lockedText(lockedReason)"
      :placeholder="text.placeholder"
      spellcheck="false"
      @input="emit('input', $event)"
      @change="emit('change')"
    />
    <span :id="`${fieldId}-hint`" class="field-hint" :class="{ 'field-error': isInvalid }">{{ hint }}</span>
  </label>
</template>
