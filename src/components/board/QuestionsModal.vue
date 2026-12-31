<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, useId, watch } from 'vue'
import { phase999Api } from '@/services/phase999Api'
import { askerTab, askingOrchestratorTabTitle, lanesFurthestFirst, type OpenTab } from '@/shared/openSessions'
import type { Question } from '@/shared/projectTypes'
import { endedAtOf, groupQuestions, isBlankText, isUndelivered, openQuestionCount, questionOutcome } from '@/shared/questions'
import { relativeAge } from '@/shared/relativeAge'
import { checkTabsAmong } from '@/stores/agentRuns'
import { useQuestionsStore } from '@/stores/questions'
import { useBackdropPress } from './backdropPress'
import { useBoardContext } from './boardContext'
import { formatDateTime } from './boardFormat'
import { useLaneClock } from './laneClock'
import QuestionCard from './QuestionCard.vue'

const emit = defineEmits<{ close: []; openTicket: [ticketId: string] }>()

const { projectPath, board } = useBoardContext()
const store = useQuestionsStore()
const nowMs = useLaneClock()
const { notePressTarget, closeIfPressStartedOnBackdrop } = useBackdropPress()

const titleId = useId()
const modalRoot = ref<HTMLElement | null>(null)
const closeButton = ref<HTMLButtonElement | null>(null)
const statusLine = ref<HTMLElement | null>(null)
const status = ref('Each answer goes to the agent that asked.')
onMounted(() => closeButton.value?.focus())
onUnmounted(() => store.catchUpOnSkippedReload())

const questions = computed(() => store.questionsByProject[projectPath.value])
const loadError = computed(() => store.loadErrorByProject[projectPath.value])

const idsSeenOpen = new Set<string>()
watch(
  questions,
  (shown = []) => {
    for (const { id, state } of shown) if (state === 'open') idsSeenOpen.add(id)
  },
  { immediate: true, flush: 'sync' }
)
const endedWhileTyping = ({ id, state }: Question) =>
  state !== 'open' && idsSeenOpen.has(id) && !isBlankText(store.draftById[id] ?? '')

const groups = computed(() => groupQuestions(questions.value ?? [], endedWhileTyping))
const openCount = computed(() => openQuestionCount(questions.value ?? []))
const isEndedShown = ref(false)

const ticketTitleById = computed(() => new Map(board.value.tickets.map(({ id, title }) => [id, title])))
const laneNameById = computed(() => new Map(lanesFurthestFirst(board.value).map(({ id, name }) => [id, name])))

const canGoToTabs = phase999Api.canFocusTerminalTab()
const openOrchestratorTabs = ref<OpenTab[]>([])
const orchestratorTitles = computed(() => {
  const waiting = (questions.value ?? []).filter((question) => question.state === 'open' || isUndelivered(question))
  const titles = waiting.map((question) => askingOrchestratorTabTitle(board.value, question))
  return [...new Set(titles.filter((title) => title !== undefined))]
})
watch(
  () => JSON.stringify(orchestratorTitles.value),
  async (_titles, _previousTitles, onCleanup) => {
    if (!canGoToTabs || orchestratorTitles.value.length === 0) return
    let isOutdated = false
    onCleanup(() => (isOutdated = true))
    const { openTabs } = await checkTabsAmong(orchestratorTitles.value)
    if (!isOutdated) openOrchestratorTabs.value = openTabs
  },
  { immediate: true }
)

const cardProps = (question: Question) => ({
  question,
  ticketTitle: ticketTitleById.value.get(question.ticketId ?? ''),
  laneName: laneNameById.value.get(question.laneId ?? ''),
  tab: canGoToTabs ? askerTab(board.value, question, openOrchestratorTabs.value) : undefined
})

const firstLineOf = (text: string) => text.trim().split('\n', 1)[0]

const focusCard = (id: string) => modalRoot.value?.querySelector<HTMLElement>(`[data-question-id="${id}"]`)?.focus()

const isFocusLost = () => modalRoot.value !== null && !modalRoot.value.contains(document.activeElement)

const send = async ({ id, ticketNumber }: Question) => {
  const position = groups.value.open.findIndex((question) => question.id === id)
  const laterIds = groups.value.open.slice(position + 1).map((question) => question.id)
  const outcome = await store.sendAnswer(id)
  void store.catchUpOnSkippedReload()
  if (outcome !== 'sent') return
  const savedAnswer = ticketNumber === undefined ? 'Answer saved.' : `Answer saved for #${ticketNumber}.`
  status.value = `${savedAnswer} Waiting for the agent to confirm it.`
  await nextTick()
  if (!isFocusLost()) return
  const stillOpen = groups.value.open.filter(({ state }) => state === 'open')
  const nextQuestion = stillOpen.find((question) => laterIds.includes(question.id)) ?? stillOpen[0]
  if (nextQuestion) focusCard(nextQuestion.id)
  else statusLine.value?.focus()
}

const reopen = async ({ id, asker }: Question) => {
  const isOpenAgain = await store.reopen(id)
  if (!isOpenAgain) return
  const fallback = asker === 'ticket-agent' ? ", or to the ticket's next agent if that one has ended" : ''
  status.value = `Reopened. The answer goes to the agent that asked${fallback}.`
  await nextTick()
  focusCard(id)
}
</script>

<template>
  <div
    class="modal-backdrop"
    @pointerdown="notePressTarget"
    @click="closeIfPressStartedOnBackdrop($event, () => emit('close'))"
  >
    <section
      ref="modalRoot"
      class="modal open-tab-modal questions-modal"
      role="dialog"
      aria-modal="true"
      :aria-labelledby="titleId"
      @click="store.catchUpOnSkippedReload()"
      @keyup="store.catchUpOnSkippedReload()"
    >
      <header class="open-tab-header">
        <h2 :id="titleId">Questions</h2>
        <button ref="closeButton" type="button" class="secondary icon-button" title="Close (Esc)" aria-label="Close" @click="emit('close')">×</button>
      </header>
      <p ref="statusLine" class="questions-status" role="status" tabindex="-1">{{ status }}</p>

      <div class="open-tab-lists">
        <div v-if="loadError" role="alert" class="question-footer">
          <p class="field-error">Couldn't load the questions: {{ loadError }}</p>
          <button type="button" class="secondary" @click="store.load(projectPath)">Try again</button>
        </div>

        <section v-if="questions || !loadError" class="open-tab-list">
          <h3 class="eyebrow">
            <span>Open</span>
            <span v-if="openCount > 0">{{ openCount }}</span>
          </h3>
          <ul v-if="groups.open.length > 0" class="question-list">
            <li v-for="question in groups.open" :key="question.id">
              <QuestionCard
                v-bind="cardProps(question)"
                :is-kept-in-open="question.state !== 'open'"
                @send="send(question)"
                @reopen="reopen(question)"
                @open-ticket="emit('openTicket', $event)"
              />
            </li>
          </ul>
          <p v-else-if="!questions" class="open-tab-empty">Loading…</p>
          <p v-else-if="!loadError" class="open-tab-empty">
            No open questions. When an agent needs an answer from you, its question shows up here.
          </p>
        </section>

        <section v-if="groups.undelivered.length > 0" class="open-tab-list">
          <h3 class="eyebrow">
            <span>Not delivered yet</span>
            <span>{{ groups.undelivered.length }}</span>
          </h3>
          <ul class="question-list">
            <li v-for="question in groups.undelivered" :key="question.id">
              <QuestionCard v-bind="cardProps(question)" @open-ticket="emit('openTicket', $event)" />
            </li>
          </ul>
        </section>

        <details
          v-if="groups.ended.length > 0"
          class="open-tab-list questions-ended"
          @toggle="isEndedShown = ($event.target as HTMLDetailsElement).open"
        >
          <summary>
            <h3 class="eyebrow">
              <span>Ended</span>
              <span>{{ groups.ended.length }}</span>
            </h3>
          </summary>
          <ul v-if="isEndedShown">
            <li v-for="question in groups.ended" :key="question.id">
              <details class="question-ended">
                <summary>
                  <span class="open-tab-name">{{ firstLineOf(question.question) }}</span>
                  <span class="question-ended-result">{{ questionOutcome(question) }}</span>
                  <time class="question-age" :datetime="endedAtOf(question)" :title="formatDateTime(endedAtOf(question))">{{ relativeAge(endedAtOf(question), nowMs) }}</time>
                </summary>
                <QuestionCard v-bind="cardProps(question)" @reopen="reopen(question)" @open-ticket="emit('openTicket', $event)" />
              </details>
            </li>
          </ul>
        </details>
      </div>
    </section>
  </div>
</template>
