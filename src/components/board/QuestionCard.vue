<script setup lang="ts">
import { computed, ref } from 'vue'
import type { OpenTab } from '@/shared/openSessions'
import type { Question } from '@/shared/projectTypes'
import { isBlankText, isUndelivered, questionOutcome } from '@/shared/questions'
import { relativeAge } from '@/shared/relativeAge'
import { useQuestionsStore } from '@/stores/questions'
import { formatDateTime } from './boardFormat'
import { focusAgentTab } from './focusAgentTab'
import { useLaneClock } from './laneClock'

const props = defineProps<{
  question: Question
  ticketTitle?: string
  laneName?: string
  tab?: OpenTab
  isKeptInOpen?: boolean
}>()
const emit = defineEmits<{ send: []; reopen: []; openTicket: [ticketId: string] }>()

const COPIED_LABEL_MS = 2_000
const ASKER_LABELS = { 'ticket-agent': 'Ticket agent', 'lane-orchestrator': 'Lane orchestrator', lead: 'Lead orchestrator' }
const SEND_SHORTCUT = navigator.platform.startsWith('Mac') ? '⌘Enter' : 'Ctrl+Enter'

const questions = useQuestionsStore()
const nowMs = useLaneClock()

const isOpen = computed(() => props.question.state === 'open')
const isTicketDeleted = computed(() => props.question.ticketId !== undefined && props.ticketTitle === undefined)
const canReopen = computed(() => props.question.state === 'over' && !isTicketDeleted.value)
const isWaitingForAgent = computed(() => isUndelivered(props.question) && !props.isKeptInOpen)
const draft = computed(() => questions.draftById[props.question.id] ?? '')
const isSending = computed(() => Boolean(questions.sendingById[props.question.id]))
const canSend = computed(() => !isSending.value && !isBlankText(draft.value))
const hasUnsentText = computed(() => !isOpen.value && !isBlankText(draft.value))
const error = computed(() => questions.errorById[props.question.id])

const askedBy = computed(() => {
  const { asker, laneId } = props.question
  const askerLabel = ASKER_LABELS[asker]
  return laneId ? `${askerLabel} · asked in ${props.laneName ?? 'a deleted lane'}` : askerLabel
})
const shownTime = computed(() => {
  const { answeredAt, askedAt } = props.question
  return isWaitingForAgent.value && answeredAt ? { at: answeredAt, prefix: 'Answered ' } : { at: askedAt, prefix: '' }
})
const missedSendReason = computed(() =>
  props.question.state === 'answered' ? 'Already answered' : questionOutcome(props.question)
)

const keepDraft = (event: Event) => {
  questions.draftById[props.question.id] = (event.target as HTMLTextAreaElement).value
}

const send = () => {
  if (canSend.value) emit('send')
}
const sendWithShortcut = (event: KeyboardEvent) => {
  const isShortcut = (event.metaKey || event.ctrlKey) && !event.isComposing
  if (!isShortcut) return
  event.preventDefault()
  if (!event.repeat && isOpen.value) send()
}

const copyResult = ref<{ text: string; isCopied: boolean }>()
let copiedLabelTimer: ReturnType<typeof setTimeout> | undefined
const copy = async (text: string) => {
  clearTimeout(copiedLabelTimer)
  try {
    await navigator.clipboard.writeText(text)
  } catch {
    copyResult.value = { text, isCopied: false }
    return
  }
  copyResult.value = { text, isCopied: true }
  copiedLabelTimer = setTimeout(() => (copyResult.value = undefined), COPIED_LABEL_MS)
}
const isCopied = (text?: string) => copyResult.value?.isCopied && copyResult.value.text === text

const isGoingToTab = ref(false)
const missingTabNotice = ref<string | null>(null)
const goToTab = async () => {
  if (!props.tab || isGoingToTab.value) return
  isGoingToTab.value = true
  missingTabNotice.value = null
  missingTabNotice.value = await focusAgentTab(props.tab)
  isGoingToTab.value = false
}
</script>

<template>
  <article class="question" tabindex="-1" :data-question-id="question.id">
    <div class="question-heading">
      <button v-if="question.ticketId && !isTicketDeleted" type="button" class="question-ticket" @click="emit('openTicket', question.ticketId)">
        #{{ question.ticketNumber }} {{ ticketTitle }}
      </button>
      <span v-else class="question-ticket">{{ isTicketDeleted ? `#${question.ticketNumber} (deleted)` : 'Whole board' }}</span>
      <time class="question-age" :datetime="shownTime.at" :title="formatDateTime(shownTime.at)">{{ shownTime.prefix }}{{ relativeAge(shownTime.at, nowMs) }}</time>
      <span class="question-asker">{{ askedBy }}</span>
    </div>

    <p class="question-text">{{ question.question }}</p>
    <div v-if="question.recommendation" class="question-quote">
      <span class="question-label">Recommendation</span>
      <p>{{ question.recommendation }}</p>
    </div>

    <p v-if="hasUnsentText" :role="isKeptInOpen ? 'alert' : undefined">
      <span class="question-outcome">{{ missedSendReason }}.</span> Your answer wasn't sent.
    </p>
    <div v-if="question.answer !== undefined" class="question-quote">
      <span class="question-label">{{ hasUnsentText ? 'The answer that counts' : 'Answer' }}</span>
      <p>{{ question.answer }}</p>
    </div>

    <label v-if="isOpen || hasUnsentText">
      <span class="question-label">{{ isOpen ? 'Your answer' : 'Your text, not sent' }}</span>
      <textarea :value="draft" :readonly="!isOpen || isSending" @input="keepDraft" @keydown.enter="sendWithShortcut" />
    </label>

    <p v-if="error" class="field-error" role="alert">{{ error }}</p>
    <p v-if="missingTabNotice" class="field-error" role="alert">{{ missingTabNotice }}</p>
    <p v-if="copyResult && !copyResult.isCopied" class="field-error" role="alert">Couldn't copy. Select the text instead.</p>

    <div v-if="isOpen || hasUnsentText || isWaitingForAgent || canReopen" class="question-footer">
      <p v-if="isOpen">A sent answer can't be changed. {{ SEND_SHORTCUT }} sends.</p>
      <button v-if="hasUnsentText" type="button" class="secondary" @click="copy(draft)">{{ isCopied(draft) ? 'Copied' : 'Copy your text' }}</button>
      <button v-if="isWaitingForAgent && question.answer !== undefined" type="button" class="secondary" @click="copy(question.answer)">
        {{ isCopied(question.answer) ? 'Copied' : 'Copy' }}
      </button>
      <button v-if="tab && (isOpen || isWaitingForAgent)" type="button" class="secondary" @click="goToTab">Go to tab</button>
      <button v-if="canReopen" type="button" class="secondary" @click="emit('reopen')">Reopen</button>
      <button v-if="isOpen" type="button" class="secondary question-send" :aria-disabled="!canSend" @click="send">
        {{ isSending ? 'Sending…' : 'Send' }}
      </button>
    </div>
  </article>
</template>
