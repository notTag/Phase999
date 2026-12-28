<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import PromptRulesEditor from '@/components/PromptRulesEditor.vue'
import { promptRules, rulesToPrompt } from '@/shared/projectTypes'
import { useBoardContext } from './boardContext'

const { projectPath, store } = useBoardContext()
const editedBoardPath = projectPath.value

const savedList = computed(() => rulesToPrompt(store.board(editedBoardPath).standingAnswers ?? []))
const shownList = ref(savedList.value)
let unsavedList: string | null = null

const holdDraft = (list: string) => {
  unsavedList = list
}

const showSavedList = () => {
  if (savedList.value === shownList.value) return
  unsavedList = null
  shownList.value = savedList.value
}

let pendingSaves = 0
watch(savedList, () => {
  if (pendingSaves === 0) showSavedList()
})

const save = async (list: string) => {
  unsavedList = null
  shownList.value = list
  pendingSaves += 1
  await store.setStandingAnswers(editedBoardPath, promptRules(list))
  pendingSaves -= 1
  if (pendingSaves === 0) showSavedList()
}

onBeforeUnmount(() => {
  if (unsavedList !== null && unsavedList !== shownList.value) void save(unsavedList)
})
</script>

<template>
  <div class="standing-answers">
    <p class="eyebrow">Standing answers</p>
    <p class="field-hint">
      Things you've already decided for this board. Every ticket agent, lane orchestrator and Lead orchestrator acts on them
      instead of asking you. Write the question or action, then your answer.
    </p>
    <PromptRulesEditor
      :prompt="shownList"
      label="Standing"
      noun="answer"
      new-rule-label="New standing answer"
      empty-text="No standing answers yet. Agents ask you each time."
      placeholder="e.g. Delete merged local branches and worktrees: yes"
      single-line
      :offers-global-rules="false"
      @save="save"
      @draft="holdDraft"
    />
    <p class="field-hint">
      Changes reach agents started from now on. Agents already running keep the answers they started with.
    </p>
  </div>
</template>

<style scoped>
.standing-answers {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.standing-answers :deep(p) {
  margin: 0;
}

.standing-answers .field-hint {
  max-width: 65ch;
}

.standing-answers :deep(.prompt-rules .graph-rule textarea) {
  min-height: 0;
}

.standing-answers :deep(.graph-rule-controls) {
  --rule-control-height: 40px;
}
</style>
